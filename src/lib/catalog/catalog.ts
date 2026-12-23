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
  try {
    const res = await fetch(`/api/prepare?id=${encodeURIComponent(videoId)}`, {
      credentials: "omit",
      cache: "no-store",
    });
    if (!res.ok || !res.body) return null;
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
    while (result === null && !finished) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    // Keep draining the rest in the background so the download finishes.
    void readerPromise.catch(() => undefined);
    return result;
  } catch {
    return null;
  }
}

export const catalog = {
  search: (q: string, type: SearchType = "all") => call<SearchResponse>({ op: "search", q, type }),
  track: (id: string) => call<TrackDetails>({ op: "track", id }),
  stream: async (id: string, codec?: "opus" | "aac") => {
    // Inside the app wrapper the phone resolves with its own address, which
    // YouTube does not bot-check. In a browser this returns null straight away
    // and the Worker resolves as always.
    const native = await resolveNativeStream(id, codec);
    if (native) return native;
    const cloud = await resolveCloudStream(id);
    if (cloud) return cloud;
    return call<CatalogAudioStream>({ op: "stream", id, ...(codec ? { codec } : {}) });
  },
  radio: (id: string, k = 25) => call<RadioResponse>({ op: "radio", id, k }),
  album: (id: string) => call<AlbumDetails>({ op: "album", id }),
  artist: (id: string) => call<ArtistDetails>({ op: "artist", id }),
  playlist: (id: string) => call<CatalogPlaylistDetails>({ op: "playlist", id }),
};
