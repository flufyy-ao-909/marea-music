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

export const catalog = {
  search: (q: string, type: SearchType = "all") => call<SearchResponse>({ op: "search", q, type }),
  track: (id: string) => call<TrackDetails>({ op: "track", id }),
  stream: async (id: string, codec?: "opus" | "aac") => {
    // Inside the app wrapper the phone resolves with its own address, which
    // YouTube does not bot-check. In a browser this returns null straight away
    // and the Worker resolves as always.
    const native = await resolveNativeStream(id, codec);
    if (native) return native;
    return call<CatalogAudioStream>({ op: "stream", id, ...(codec ? { codec } : {}) });
  },
  radio: (id: string, k = 25) => call<RadioResponse>({ op: "radio", id, k }),
  album: (id: string) => call<AlbumDetails>({ op: "album", id }),
  artist: (id: string) => call<ArtistDetails>({ op: "artist", id }),
  playlist: (id: string) => call<CatalogPlaylistDetails>({ op: "playlist", id }),
};
