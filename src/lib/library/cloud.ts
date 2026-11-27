import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";
import {
  addSharedTrack,
  createSharedPlaylist,
  deleteSharedPlaylist,
  getSharedPlaylist,
  getSharedTracks,
  removeSharedTrack,
  updateSharedPlaylist,
} from "@/lib/social/api";
import {
  readLibrary,
  writeLibrary,
  type LibraryPlaylist,
  type PlaylistItem,
  type SavedItem,
  type SavedType,
} from "./store";

interface PlaylistRow {
  id: string;
  title: string;
  description: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  cover_url: string | null;
  track_count: number;
}

function db() {
  return getSupabase();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("Inicia sesión para usar tu biblioteca.");
  return id;
}

export function toLibraryPlaylist(row: PlaylistRow): LibraryPlaylist {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    isPublic: row.is_public,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: [],
    trackCount: row.track_count,
    ...(row.cover_url ? { coverUrls: [row.cover_url] } : {}),
  };
}

// ---- playlists --------------------------------------------------------------

export async function listCloudPlaylists(): Promise<LibraryPlaylist[]> {
  const { data, error } = await db()
    .from("playlist_overview")
    .select("*")
    .eq("is_owner", true)
    .eq("kind", "personal")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => toLibraryPlaylist(row as PlaylistRow));
}

export async function createCloudPlaylist(title: string): Promise<LibraryPlaylist> {
  const created = await createSharedPlaylist(title, false, "personal");
  return toLibraryPlaylist({
    id: created.id,
    title: created.title,
    description: created.description,
    is_public: created.is_public,
    created_at: created.created_at,
    updated_at: created.updated_at,
    cover_url: created.cover_url,
    track_count: created.track_count,
  });
}

export async function addCloudTrack(playlistId: string, track: Track): Promise<void> {
  await addSharedTrack(playlistId, track);
}

export async function removeCloudTrack(rowId: string): Promise<void> {
  await removeSharedTrack(rowId);
}

export async function deleteCloudPlaylist(playlistId: string): Promise<void> {
  await deleteSharedPlaylist(playlistId);
}

export async function renameCloudPlaylist(playlistId: string, title: string): Promise<void> {
  await updateSharedPlaylist(playlistId, { title: title.trim() });
}

export async function getCloudPlaylist(id: string) {
  const playlist = await getSharedPlaylist(id);
  if (!playlist) return undefined;
  const rows = await getSharedTracks(id);
  const items: PlaylistItem[] = rows.map((row) => ({
    id: row.id,
    track: row.track,
    addedAt: row.added_at,
  }));
  const view: LibraryPlaylist = { ...toLibraryPlaylist(playlist), items };
  return {
    playlist: view,
    tracks: items.map((item) => ({ ...item.track, playlistItemId: item.id })),
  };
}

// ---- liked songs ------------------------------------------------------------

export async function listCloudLikes(): Promise<Track[]> {
  const { data, error } = await db()
    .from("library_likes")
    .select("track")
    .order("liked_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => (row as { track: Track }).track);
}

export async function setCloudLike(track: Track, liked: boolean): Promise<void> {
  const userId = await currentUserId();
  if (liked) {
    const { error } = await db()
      .from("library_likes")
      .delete()
      .eq("user_id", userId)
      .eq("track_id", track.id);
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("library_likes")
    .upsert(
      { user_id: userId, track_id: track.id, track, liked_at: new Date().toISOString() },
      { onConflict: "user_id,track_id" },
    );
  if (error) throw error;
  // Liking a song removes it from the dislikes: the two are exclusive.
  await db().from("library_dislikes").delete().eq("user_id", userId).eq("track_id", track.id);
}

// ---- disliked songs ---------------------------------------------------------

export async function listCloudDislikes(): Promise<Track[]> {
  const { data, error } = await db()
    .from("library_dislikes")
    .select("track")
    .order("disliked_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => (row as { track: Track }).track);
}

export async function setCloudDislike(track: Track, disliked: boolean): Promise<void> {
  const userId = await currentUserId();
  if (disliked) {
    const { error } = await db()
      .from("library_dislikes")
      .delete()
      .eq("user_id", userId)
      .eq("track_id", track.id);
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("library_dislikes")
    .upsert(
      { user_id: userId, track_id: track.id, track, disliked_at: new Date().toISOString() },
      { onConflict: "user_id,track_id" },
    );
  if (error) throw error;
  // A song cannot be liked and disliked at the same time.
  await db().from("library_likes").delete().eq("user_id", userId).eq("track_id", track.id);
}

export async function setCloudDislikesMany(tracks: Track[], disliked: boolean): Promise<number> {
  const userId = await currentUserId();
  const unique = new Map<string, Track>();
  for (const track of tracks) if (track.id) unique.set(track.id, track);
  const ids = [...unique.keys()];
  if (!ids.length) return 0;
  if (disliked) {
    const { error } = await db()
      .from("library_dislikes")
      .delete()
      .eq("user_id", userId)
      .in("track_id", ids);
    if (error) throw error;
    return 0;
  }
  const dislikedAt = new Date().toISOString();
  const { error } = await db()
    .from("library_dislikes")
    .upsert(
      ids.map((id) => ({
        user_id: userId,
        track_id: id,
        track: unique.get(id)!,
        disliked_at: dislikedAt,
      })),
      { onConflict: "user_id,track_id" },
    );
  if (error) throw error;
  // Banning a whole list also drops any likes inside it, as the two are exclusive.
  const { error: likeError } = await db()
    .from("library_likes")
    .delete()
    .eq("user_id", userId)
    .in("track_id", ids);
  if (likeError) throw likeError;
  return ids.length;
}

// ---- saved albums, artists and playlists ------------------------------------

export async function listCloudSaved(kind: SavedType): Promise<SavedItem[]> {
  const { data, error } = await db()
    .from("library_saved")
    .select("item_id, title, subtitle, cover_url, saved_at")
    .eq("kind", kind)
    .order("saved_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => {
    const item = row as {
      item_id: string;
      title: string;
      subtitle: string;
      cover_url: string;
      saved_at: string;
    };
    return {
      id: item.item_id,
      title: item.title,
      subtitle: item.subtitle,
      coverUrl: item.cover_url,
      savedAt: item.saved_at,
    };
  });
}

export async function setCloudSaved(
  kind: SavedType,
  item: SavedItem,
  saved: boolean,
): Promise<void> {
  const userId = await currentUserId();
  if (saved) {
    const { error } = await db()
      .from("library_saved")
      .delete()
      .eq("user_id", userId)
      .eq("kind", kind)
      .eq("item_id", item.id);
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("library_saved")
    .upsert(
      {
        user_id: userId,
        kind,
        item_id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        cover_url: item.coverUrl ?? "",
        saved_at: new Date().toISOString(),
      },
      { onConflict: "user_id,kind,item_id" },
    );
  if (error) throw error;
}

// ---- moving the device library to the account -------------------------------

const PLAYLIST_FLAG = "marea:library:cloud-import:v1:";
const ITEMS_FLAG = "marea:library:items-import:v1:";

/**
 * Moves the playlists that were stored on this device into the account once, so
 * nothing is lost when the library becomes account backed.
 */
export async function importDevicePlaylists(userId: string): Promise<number> {
  if (typeof window === "undefined") return 0;
  const key = `${PLAYLIST_FLAG}${userId}`;
  if (window.localStorage.getItem(key)) return 0;
  const pending = readLibrary(userId).playlists;
  window.localStorage.setItem(key, "1");
  let imported = 0;
  for (const playlist of pending) {
    try {
      const created = await createSharedPlaylist(
        playlist.title || "Lista importada",
        Boolean(playlist.isPublic),
        "personal",
      );
      for (const item of playlist.items) {
        await addSharedTrack(created.id, item.track);
      }
      imported += 1;
    } catch {
      // A single broken list must not block the rest of the library.
    }
  }
  writeLibrary(userId, { ...readLibrary(userId), playlists: [] });
  return imported;
}

export interface LibraryUploadResult {
  likes: number;
  albums: number;
  artists: number;
  playlists: number;
}

/**
 * Pushes everything the device still holds (liked songs, saved albums and
 * artists, playlists) into the account. Safe to call repeatedly: it upserts.
 */
export async function uploadDeviceLibrary(): Promise<LibraryUploadResult> {
  const userId = await currentUserId();
  const local = readLibrary(userId);
  const result: LibraryUploadResult = { likes: 0, albums: 0, artists: 0, playlists: 0 };

  for (const track of local.liked) {
    try {
      await setCloudLike(track, false);
      result.likes += 1;
    } catch {
      // Keep going: one bad row should not stop the upload.
    }
  }

  const kinds: SavedType[] = ["albums", "artists", "playlists"];
  for (const kind of kinds) {
    for (const item of local.saved[kind] ?? []) {
      try {
        await setCloudSaved(kind, item, false);
        if (kind === "albums") result.albums += 1;
        if (kind === "artists") result.artists += 1;
      } catch {
        // Same here.
      }
    }
  }

  for (const playlist of local.playlists) {
    try {
      const created = await createSharedPlaylist(
        playlist.title || "Lista importada",
        Boolean(playlist.isPublic),
        "personal",
      );
      for (const item of playlist.items) await addSharedTrack(created.id, item.track);
      result.playlists += 1;
    } catch {
      // Same here.
    }
  }

  writeLibrary(userId, {
    ...readLibrary(userId),
    liked: [],
    playlists: [],
    saved: { albums: [], artists: [], playlists: [] },
  });
  try {
    window.localStorage.setItem(`${ITEMS_FLAG}${userId}`, "1");
    window.localStorage.setItem(`${PLAYLIST_FLAG}${userId}`, "1");
  } catch {
    // Private mode: nothing else to do.
  }
  return result;
}

/** One-time upload of the liked songs and saved items left on this device. */
export async function importDeviceItems(userId: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(`${ITEMS_FLAG}${userId}`)) return;
  await uploadDeviceLibrary();
}
