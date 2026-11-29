import { catalog } from "@/lib/catalog/catalog";
import { importSpotifyPlaylist } from "@/lib/catalog/import.functions";
import type { ImportedListTrack } from "@/lib/catalog/spotify-list";
import { listCloudLikes, setCloudLike } from "@/lib/library/cloud";
import { isLowQualityTrack } from "@/lib/music/quality";
import { toClientTrack, type Track } from "@/lib/music/model";

export interface FavoritesImportResult {
  total: number;
  added: number;
  missed: number;
  source: string;
}

export type ImportProgress = (done: number, total: number, label: string) => void;

const MAX_TRACKS = 40;

/** Splits "Canción - Artista" lines pasted by hand. */
export function parseSongLines(text: string): ImportedListTrack[] {
  const out: ImportedListTrack[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw
      .trim()
      .replace(/^[\s\d.)-]+/, "")
      .trim();
    if (!line) continue;
    const index = line.lastIndexOf(" - ");
    const title = (index > 0 ? line.slice(0, index) : line).trim();
    const artist = index > 0 ? line.slice(index + 3).trim() : "";
    if (!title) continue;
    const key = `${title.toLowerCase()}|${artist.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, artist });
  }
  return out;
}

function youtubePlaylistId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\.|^m\./, "");
    if (!host.endsWith("youtube.com")) return null;
    return parsed.searchParams.get("list");
  } catch {
    return null;
  }
}

async function candidatesFrom(input: { url?: string; text?: string }): Promise<{
  source: string;
  tracks: ImportedListTrack[];
}> {
  const text = input.text?.trim() ?? "";
  const url = input.url?.trim() ?? "";

  if (text) {
    const tracks = parseSongLines(text);
    if (!tracks.length) throw new Error("No encontramos canciones en ese texto.");
    return { source: "Tu lista", tracks: tracks.slice(0, MAX_TRACKS) };
  }

  if (!url) throw new Error("Pega un enlace o una lista de canciones.");

  const listId = youtubePlaylistId(url);
  if (listId) {
    const playlist = await catalog.playlist(listId);
    const tracks: ImportedListTrack[] = playlist.tracks
      .map((track) => toClientTrack(track))
      .filter((track) => track.title)
      .map((track) => ({
        title: track.title,
        artist: track.artistList?.map((artist) => artist.name).join(", ") ?? track.artists,
      }));
    if (!tracks.length) throw new Error("Esa lista de YouTube está vacía o es privada.");
    return { source: playlist.title || "Lista de YouTube", tracks: tracks.slice(0, MAX_TRACKS) };
  }

  if (/open\.spotify\.com|play\.spotify\.com/i.test(url)) {
    const result = await importSpotifyPlaylist({ data: { url } });
    if (!result.ok) throw new Error(result.message);
    return { source: result.title, tracks: result.tracks.slice(0, MAX_TRACKS) };
  }

  throw new Error(
    "De momento importamos listas de Spotify y YouTube, o una lista pegada a mano (Canción - Artista).",
  );
}

async function findTrack(candidate: ImportedListTrack): Promise<Track | null> {
  const queries = [
    [candidate.artist, candidate.title].filter(Boolean).join(" ").trim(),
    `${candidate.title} ${candidate.artist}`.trim(),
    candidate.title,
  ].filter(Boolean);

  for (const query of queries) {
    try {
      const result = await catalog.search(query, "track");
      const track = result.items
        .filter((item) => item.type === "track")
        .map((item) => toClientTrack(item))
        .find((item) => item.id && !isLowQualityTrack(item));
      if (track) return track;
    } catch {
      // Try the next query shape.
    }
  }
  return null;
}

/**
 * Matches every song of the pasted list against the Marea catalog and saves the
 * ones it finds into the account's liked songs.
 */
export async function importFavorites(
  input: { url?: string; text?: string },
  onProgress?: ImportProgress,
): Promise<FavoritesImportResult> {
  const { source, tracks } = await candidatesFrom(input);
  const existing = new Set((await listCloudLikes()).map((track) => track.id));
  let added = 0;
  let missed = 0;

  for (const [index, candidate] of tracks.entries()) {
    onProgress?.(
      index,
      tracks.length,
      `${candidate.title}${candidate.artist ? ` · ${candidate.artist}` : ""}`,
    );
    const track = await findTrack(candidate);
    if (!track || existing.has(track.id)) {
      if (!track) missed += 1;
      continue;
    }
    try {
      await setCloudLike(track, false);
      existing.add(track.id);
      added += 1;
    } catch {
      missed += 1;
    }
  }

  onProgress?.(tracks.length, tracks.length, "Listo");
  return { total: tracks.length, added, missed, source };
}
