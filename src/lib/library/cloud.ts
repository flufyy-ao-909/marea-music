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
import { readLibrary, writeLibrary, type LibraryPlaylist, type PlaylistItem } from "./store";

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

const IMPORT_FLAG = "marea:library:cloud-import:v1:";

/**
 * Moves the playlists that were stored on this device into the account once, so
 * nothing is lost when the library becomes account backed.
 */
export async function importDevicePlaylists(userId: string): Promise<number> {
  if (typeof window === "undefined") return 0;
  const key = `${IMPORT_FLAG}${userId}`;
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
