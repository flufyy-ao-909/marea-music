// Browser wrapper around the catalog server function.
import { catalogCall } from "./catalog.functions";
import { resolveNativeStream } from "./native-stream";
import type { CatalogRequest } from "./catalog-schema";
import type {
  AlbumDetails,
  ArtistDetails,
  CatalogPlaylistDetails,
  RadioResponse,
  SearchResponse,
  SearchType,
  TrackDetails,
} from "@/lib/music/contracts";
import type { ResolvedMusicLink } from "./links";
import type { DiscoveryResult } from "./discovery";

export interface CatalogAudioStream {
  url: string;
  mimeType: string;
  codec: "opus" | "aac";
  bitrate: number;
  itag: number;
  expiresAt: string | null;
  contentLength?: number;
}

// Stored audio lives in Marea itself and never expires. Remembering the stream
// for each song means replaying it later (or switching back to it) starts with
// no /api/prepare round trip at all.
const STREAM_CACHE_KEY = "marea_stream_cache_v1";
const STREAM_CACHE_LIMIT = 120;
const STREAM_CACHE_TTL_MS = 30 * 24 * 60 * 60_000;

interface StoredStreamEntry {
  at: number;
  stream: CatalogAudioStream;
}

function streamCacheKey(id: string): string {
  return id.replace(/^yt:/, "");
}

function readStreamCache(): Record<string, StoredStreamEntry> {
  try {
    const raw = localStorage.getItem(STREAM_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, StoredStreamEntry>)
      : {};
  } catch {
    return {};
  }
}

function cachedStoredStream(id: string): CatalogAudioStream | null {
  if (typeof localStorage === "undefined") return null;
  const entry = readStreamCache()[streamCacheKey(id)];
  if (!entry || typeof entry.at !== "number" || !entry.stream) return null;
  if (typeof entry.stream.url !== "string") return null;
  if (Date.now() - entry.at > STREAM_CACHE_TTL_MS) return null;
  return entry.stream;
}

function cacheStoredStream(id: string, stream: CatalogAudioStream): void {
  // Only Marea's own /api/audio?id=... URLs are permanent; signed googlevideo
  // URLs and relay URLs expire and must not be reused. A `wait=1` URL belongs
  // to a download that was still in progress, so remembering it pinned a phone
  // to a partial song that never finished.
  if (!stream.url.startsWith("/api/audio?id=")) return;
  if (/[?&]wait=1(&|$)/.test(stream.url)) return;
  if (typeof localStorage === "undefined") return;
  try {
    const store = readStreamCache();
    store[streamCacheKey(id)] = { at: Date.now(), stream };
    const keys = Object.keys(store);
    if (keys.length > STREAM_CACHE_LIMIT) {
      keys.sort((a, b) => (store[a]?.at ?? 0) - (store[b]?.at ?? 0));
      for (const key of keys.slice(0, keys.length - STREAM_CACHE_LIMIT)) delete store[key];
    }
    localStorage.setItem(STREAM_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Storage full or unavailable; playback still resolves through the server.
  }
}

const pendingStreams = new Map<string, Promise<CatalogAudioStream>>();

async function resolveStream(id: string, codec?: "opus" | "aac"): Promise<CatalogAudioStream> {
  const cached = cachedStoredStream(id);
  if (cached) return cached;
  // Inside the app wrapper the phone resolves with its own address, which
  // YouTube does not bot-check. In a browser this returns null straight away
  // and the Worker resolves as always.
  const native = await resolveNativeStream(id, codec);
  if (native) return native;
  const cloud = await resolveCloudStream(id);
  if (cloud) {
    cacheStoredStream(id, cloud);
    return cloud;
  }
  const fallback = await call<CatalogAudioStream>({
    op: "stream",
    id,
    ...(codec ? { codec } : {}),
  });
  cacheStoredStream(id, fallback);
  return fallback;
}

export class CatalogError extends Error {
  constructor(public status: number) {
    super(status === 404 ? "No encontrado." : "El catálogo no responde. Inténtalo de nuevo.");
  }
}

async function call<T>(data: CatalogRequest): Promise<T> {
  const res = await catalogCall({ data });
  if (!res.ok) throw new CatalogError(res.status);
  return JSON.parse(res.json) as T;
}

// Links from other services (Spotify, SoundCloud, Apple Music, Deezer, YouTube).
// 422 means the link is a list or is not readable as a song.
export class LinkError extends Error {
  constructor(public status: number) {
    super("link");
  }
}

export async function resolveLink(url: string): Promise<ResolvedMusicLink> {
  const res = await catalogCall({ data: { op: "link", url } });
  if (!res.ok) throw new LinkError(res.status);
  return JSON.parse(res.json) as ResolvedMusicLink;
}

export async function discovery(
  input: {
    artists?: string[];
    genres?: string[];
    seeds?: string[];
    limit?: number;
  } = {},
): Promise<DiscoveryResult> {
  return call<DiscoveryResult>({
    op: "discovery",
    artists: input.artists ?? [],
    genres: input.genres ?? [],
    seeds: input.seeds ?? [],
    limit: input.limit ?? 10,
  });
}

async function resolveCloudStream(id: string): Promise<CatalogAudioStream | null> {
  const videoId = id.replace(/^yt:/, "");
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  // A phone that loses the network mid-lookup must not stay buffering
  // forever; give the resolver a bounded wait and let the caller fall back.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch(`/api/prepare?id=${encodeURIComponent(videoId)}`, {
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      clearTimeout(timer);
      return null;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result: CatalogAudioStream | null = null;
    let finished = false;
    const readLoop = async () => {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index = buffer.indexOf("\n");
        while (index >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          index = buffer.indexOf("\n");
          if (!line) continue;
          try {
            const msg = JSON.parse(line) as { status?: string; stream?: CatalogAudioStream };
            if (msg.status === "ready" && msg.stream?.url) result = msg.stream;
            if (msg.status === "failed") {
              finished = true;
              return;
            }
          } catch {
            // Heartbeat or partial line.
          }
        }
      }
      finished = true;
    };
    const readerPromise = readLoop();
    // Wait until the first ready/failed decision or the stream closes.
    while (result === null && !finished && !controller.signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    clearTimeout(timer);
    if (controller.signal.aborted) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    // Keep draining the rest in the background so the download finishes.
    void readerPromise.catch(() => undefined);
    return result;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export const catalog = {
  search: (q: string, type: SearchType = "all") => call<SearchResponse>({ op: "search", q, type }),
  track: (id: string) => call<TrackDetails>({ op: "track", id }),
  stream: async (id: string, codec?: "opus" | "aac") => {
    // A prefetch and a tap can ask for the same song at once; both wait on the
    // same lookup instead of sending two /api/prepare requests.
    const key = `${streamCacheKey(id)}|${codec ?? ""}`;
    const running = pendingStreams.get(key);
    if (running) return running;
    const task = resolveStream(id, codec).finally(() => {
      if (pendingStreams.get(key) === task) pendingStreams.delete(key);
    });
    pendingStreams.set(key, task);
    return task;
  },
  radio: (id: string, k = 25) => call<RadioResponse>({ op: "radio", id, k }),
  album: (id: string) => call<AlbumDetails>({ op: "album", id }),
  artist: (id: string) => call<ArtistDetails>({ op: "artist", id }),
  playlist: (id: string) => call<CatalogPlaylistDetails>({ op: "playlist", id }),
};
