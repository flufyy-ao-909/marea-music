import type { Track } from "@/lib/music/model";
import { coverOf } from "@/lib/music/model";
import {
  getActiveLibraryUser,
  newId,
  updateLibrary,
  type HistoryEntry,
  type LibraryPlaylist,
  type PlaylistItem,
  type SavedItem,
  type SavedType,
} from "./store";

export function toggleLike(userId: string, track: Track, liked: boolean): void {
  updateLibrary(userId, (current) => ({
    ...current,
    liked: liked
      ? current.liked.filter((item) => item.id !== track.id)
      : [track, ...current.liked.filter((item) => item.id !== track.id)],
  }));
}

export function createPlaylist(userId: string, title: string): LibraryPlaylist {
  const now = new Date().toISOString();
  const playlist: LibraryPlaylist = {
    id: newId(),
    title: title.trim(),
    createdAt: now,
    updatedAt: now,
    items: [],
  };
  updateLibrary(userId, (current) => ({
    ...current,
    playlists: [playlist, ...current.playlists],
  }));
  return playlist;
}

export function addToPlaylist(
  userId: string,
  playlistId: string,
  track: Track,
): PlaylistItem | null {
  const item: PlaylistItem = {
    id: newId(),
    track,
    addedAt: new Date().toISOString(),
  };
  let found = false;
  updateLibrary(userId, (current) => ({
    ...current,
    playlists: current.playlists.map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      found = true;
      return {
        ...playlist,
        updatedAt: new Date().toISOString(),
        items: [...playlist.items, item],
      };
    }),
  }));
  return found ? item : null;
}

export function removeFromPlaylist(userId: string, playlistId: string, itemId: string): void {
  updateLibrary(userId, (current) => ({
    ...current,
    playlists: current.playlists.map((playlist) =>
      playlist.id === playlistId
        ? {
            ...playlist,
            updatedAt: new Date().toISOString(),
            items: playlist.items.filter((item) => item.id !== itemId),
          }
        : playlist,
    ),
  }));
}

export function deletePlaylist(userId: string, playlistId: string): void {
  updateLibrary(userId, (current) => ({
    ...current,
    playlists: current.playlists.filter((playlist) => playlist.id !== playlistId),
  }));
}

export function savedItem(type: SavedType, snapshot: Record<string, unknown>): SavedItem {
  const singular = type === "albums" ? "album" : type === "artists" ? "artist" : "playlist";
  const nested = snapshot[singular];
  const value =
    nested && typeof nested === "object" ? (nested as Record<string, unknown>) : snapshot;
  const title =
    String(
      type === "artists" ? (value["name"] ?? "") : (value["title"] ?? value["name"] ?? ""),
    ).trim() || "Sin título";
  const count = typeof value["trackCount"] === "number" ? `${value["trackCount"]} canciones` : "";
  const year = value["year"] ? String(value["year"]) : "";
  const subtitle =
    type === "artists"
      ? "Artista"
      : type === "playlists"
        ? String(value["author"] ?? "").trim() || count || "Lista"
        : [year, count].filter(Boolean).join(" · ");
  const cover = value["cover"] as Parameters<typeof coverOf>[0] | undefined;
  return {
    id: String(value["id"] ?? snapshot["id"] ?? ""),
    title,
    subtitle,
    coverUrl: coverOf(cover),
    savedAt: new Date().toISOString(),
  };
}

export function toggleSaved(
  userId: string,
  type: SavedType,
  input: { id: string; saved: boolean; snapshot: Record<string, unknown> },
): void {
  updateLibrary(userId, (current) => {
    const list = current.saved[type];
    const next = input.saved
      ? list.filter((item) => item.id !== input.id)
      : [
          savedItem(type, { ...input.snapshot, id: input.id }),
          ...list.filter((item) => item.id !== input.id),
        ];
    return { ...current, saved: { ...current.saved, [type]: next } };
  });
}

export function recordHistory(track: Track, context?: string): void {
  // Telemetry is deliberately fire-and-forget; the player must never wait for storage.
  const userId = getActiveLibraryUser();
  if (!userId || !track.id) return;
  const entry: HistoryEntry = {
    id: newId(),
    track,
    listenedAt: new Date().toISOString(),
    ...(context ? { context } : {}),
  };
  updateLibrary(userId, (current) => ({
    ...current,
    history: [entry, ...current.history].slice(0, 250),
  }));
}
