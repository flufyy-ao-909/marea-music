// Community uploads: anyone can publish a track and everyone can listen to it.
// Files live in the public `uploads` bucket, scoped to the owner's folder.
import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";

export interface MusicUpload {
  id: string;
  user_id: string;
  title: string;
  artist: string;
  genre: string;
  audio_path: string;
  cover_path: string | null;
  duration_ms: number;
  plays: number;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

const BUCKET = "uploads";
const MAX_BYTES = 30 * 1024 * 1024;
const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;

function db() {
  return getSupabase();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("Inicia sesión para subir música.");
  return id;
}

function extensionOf(name: string, fallback: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return /^[a-z0-9]{2,5}$/.test(ext) ? ext : fallback;
}

/** Reads the duration in the browser so the list can show it before playing. */
export function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const finish = (value: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(Math.round(value));
    };
    const timer = window.setTimeout(() => finish(0), 6_000);
    audio.addEventListener("loadedmetadata", () => {
      window.clearTimeout(timer);
      finish(Number.isFinite(audio.duration) ? audio.duration * 1000 : 0);
    });
    audio.addEventListener("error", () => {
      window.clearTimeout(timer);
      finish(0);
    });
    audio.preload = "metadata";
    audio.src = url;
  });
}

export function uploadCoverUrl(upload: MusicUpload): string {
  if (!upload.cover_path) return "";
  return db().storage.from(BUCKET).getPublicUrl(upload.cover_path).data.publicUrl;
}

export function uploadToTrack(upload: MusicUpload): Track {
  const audioUrl = db().storage.from(BUCKET).getPublicUrl(upload.audio_path).data.publicUrl;
  const coverUrl = uploadCoverUrl(upload);
  return {
    id: `upload:${upload.id}`,
    title: upload.title,
    artists: upload.artist || upload.display_name || upload.username || "Marea",
    coverUrl,
    durationMs: upload.duration_ms,
    ...(audioUrl ? { audioUrl } : {}),
  };
}

export function uploadsByUser(uploads: MusicUpload[], userId: string | null | undefined) {
  if (!userId) return uploads;
  return uploads.filter((upload) => upload.user_id === userId);
}

function storageMessage(message: string): string {
  if (/bucket|not found/i.test(message)) {
    return "El almacenamiento de subidas no está configurado todavía. Aplica la migración pendiente.";
  }
  if (/payload|too large|exceeded/i.test(message)) {
    return "El archivo es demasiado grande (máximo 30 MB).";
  }
  if (/row-level security|permission|policy/i.test(message)) {
    return "Tu cuenta no puede escribir en el almacenamiento. Vuelve a iniciar sesión.";
  }
  return `No se pudo subir el archivo: ${message}`;
}

export async function listUploads(): Promise<MusicUpload[]> {
  const { data, error } = await db()
    .from("music_upload_overview")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as MusicUpload[];
}

export interface UploadInput {
  file: File;
  cover?: File | null;
  title: string;
  artist: string;
  genre: string;
}

export async function uploadMusic(input: UploadInput): Promise<MusicUpload> {
  if (input.file.size > MAX_BYTES) throw new Error("El archivo supera los 30 MB.");
  if (!input.file.type.startsWith("audio/") && !AUDIO_EXT.test(input.file.name)) {
    throw new Error("Sube un archivo de audio (mp3, m4a, ogg, wav…).");
  }
  if (!input.title.trim()) throw new Error("Ponle un título a la canción.");

  const userId = await currentUserId();
  const id = crypto.randomUUID();
  const audioPath = `${userId}/${id}.${extensionOf(input.file.name, "mp3")}`;
  const { error: audioError } = await db()
    .storage.from(BUCKET)
    .upload(audioPath, input.file, {
      contentType: input.file.type || "audio/mpeg",
      cacheControl: "86400",
      upsert: false,
    });
  if (audioError) throw new Error(storageMessage(audioError.message));

  let coverPath: string | null = null;
  if (input.cover) {
    coverPath = `${userId}/${id}-cover.${extensionOf(input.cover.name, "jpg")}`;
    const { error } = await db()
      .storage.from(BUCKET)
      .upload(coverPath, input.cover, {
        contentType: input.cover.type || "image/jpeg",
        cacheControl: "86400",
        upsert: false,
      });
    // A missing cover is cosmetic: the track still publishes with the Marea mark.
    if (error) coverPath = null;
  }

  const duration = await readAudioDuration(input.file);
  const { data, error } = await db()
    .from("music_uploads")
    .insert({
      user_id: userId,
      title: input.title.trim(),
      artist: input.artist.trim(),
      genre: input.genre.trim(),
      audio_path: audioPath,
      cover_path: coverPath,
      duration_ms: duration,
    })
    .select("id")
    .maybeSingle();
  if (error) {
    await db()
      .storage.from(BUCKET)
      .remove([audioPath, ...(coverPath ? [coverPath] : [])]);
    throw new Error(`No se pudo publicar la canción: ${error.message}`);
  }

  return {
    id: (data as { id: string } | null)?.id ?? "",
    user_id: userId,
    title: input.title.trim(),
    artist: input.artist.trim(),
    genre: input.genre.trim(),
    audio_path: audioPath,
    cover_path: coverPath,
    duration_ms: duration,
    plays: 0,
    created_at: new Date().toISOString(),
    username: "",
    display_name: "",
    avatar_url: null,
  };
}

export async function deleteUpload(upload: MusicUpload): Promise<void> {
  const { error } = await db().from("music_uploads").delete().eq("id", upload.id);
  if (error) throw error;
  await db()
    .storage.from(BUCKET)
    .remove([upload.audio_path, ...(upload.cover_path ? [upload.cover_path] : [])]);
}

/** Fire-and-forget: the listener never waits for the counter to update. */
export async function countUploadPlay(upload: MusicUpload): Promise<void> {
  if (!upload.id) return;
  try {
    await db().rpc("bump_upload_plays", { p_upload: upload.id });
  } catch {
    // The counter is cosmetic: never let it interrupt playback.
  }
}
