import type { Track } from "@/lib/liner/model";

export type SavedType = "albums" | "artists" | "playlists";

export interface SavedItem {
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  savedAt?: string;
}

export interface PlaylistItem {
  id: string;
  track: Track;
  addedAt: string;
}

export interface LibraryPlaylist {
  id: string;
  title: string;
  description?: string;
  isPublic?: boolean;
  createdAt: string;
  updatedAt: string;
  items: PlaylistItem[];
  coverUrls?: string[];
  trackCount?: number;
}

export interface HistoryEntry {
  id: string;
  track: Track;
  listenedAt: string;
  context?: string;
}

export interface LibraryData {
  version: 1;
  liked: Track[];
  playlists: LibraryPlaylist[];
  saved: Record<SavedType, SavedItem[]>;
  history: HistoryEntry[];
}

const EMPTY: LibraryData = {
  version: 1,
  liked: [],
  playlists: [],
  saved: { albums: [], artists: [], playlists: [] },
  history: [],
};

const PREFIX = "marea:library:v1:";
const cache = new Map<string, LibraryData>();
const listeners = new Map<string, Set<() => void>>();
let activeUserId: string | null = null;

function storageKey(userId: string): string {
  return `${PREFIX}${userId}`;
}

function cloneEmpty(): LibraryData {
  return {
    version: 1,
    liked: [],
    playlists: [],
    saved: { albums: [], artists: [], playlists: [] },
    history: [],
  };
}

function normalize(raw: unknown): LibraryData {
  if (!raw || typeof raw !== "object") return cloneEmpty();
  const value = raw as Partial<LibraryData>;
  const saved =
    value.saved && typeof value.saved === "object"
      ? (value.saved as Partial<Record<SavedType, SavedItem[]>>)
      : {};
  return {
    version: 1,
    liked: Array.isArray(value.liked)
      ? value.liked.filter((t) => t && typeof t.id === "string")
      : [],
    playlists: Array.isArray(value.playlists)
      ? value.playlists
          .filter((p) => p && typeof p.id === "string" && typeof p.title === "string")
          .map((p) => ({
            ...p,
            items: Array.isArray(p.items)
              ? p.items.filter((i) => i && i.track && typeof i.id === "string")
              : [],
          }))
      : [],
    saved: {
      albums: Array.isArray(saved.albums) ? saved.albums : [],
      artists: Array.isArray(saved.artists) ? saved.artists : [],
      playlists: Array.isArray(saved.playlists) ? saved.playlists : [],
    },
    history: Array.isArray(value.history)
      ? value.history.filter((h) => h && h.track && typeof h.id === "string").slice(0, 250)
      : [],
  };
}

export function getActiveLibraryUser(): string | null {
  return activeUserId;
}

export function setActiveLibraryUser(userId: string | null): void {
  activeUserId = userId;
}

export function readLibrary(userId: string | null): LibraryData {
  if (!userId || typeof window === "undefined") return EMPTY;
  const cached = cache.get(userId);
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    const next = raw ? normalize(JSON.parse(raw)) : cloneEmpty();
    cache.set(userId, next);
    return next;
  } catch {
    const next = cloneEmpty();
    cache.set(userId, next);
    return next;
  }
}

function emit(userId: string): void {
  for (const listener of listeners.get(userId) ?? []) listener();
}

export function writeLibrary(userId: string, next: LibraryData): void {
  cache.set(userId, next);
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // A full or unavailable localStorage should not break the player.
  }
  emit(userId);
}

export function updateLibrary(
  userId: string,
  update: (current: LibraryData) => LibraryData,
): LibraryData {
  const next = update(readLibrary(userId));
  writeLibrary(userId, next);
  return next;
}

export function subscribeLibrary(userId: string, listener: () => void): () => void {
  let set = listeners.get(userId);
  if (!set) {
    set = new Set();
    listeners.set(userId, set);
  }
  set.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== storageKey(userId)) return;
    cache.delete(userId);
    listener();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    set?.delete(listener);
    if (!set?.size) listeners.delete(userId);
    window.removeEventListener("storage", onStorage);
  };
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function playlistCover(playlist: LibraryPlaylist): string | undefined {
  return (
    playlist.items.find((item) => item.track.coverUrl)?.track.coverUrl ?? playlist.coverUrls?.[0]
  );
}

export function playlistView(playlist: LibraryPlaylist): LibraryPlaylist {
  return {
    ...playlist,
    items: playlist.items,
    trackCount: playlist.items.length,
    ...(playlistCover(playlist) ? { coverUrls: [playlistCover(playlist) as string] } : {}),
  };
}

export { EMPTY as EMPTY_LIBRARY };
