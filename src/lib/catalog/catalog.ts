// Browser wrapper around the catalog server function.
import { catalogCall } from "./catalog.functions";
import type { CatalogRequest } from "./catalog-schema";
import type {
  AlbumDetails, ArtistDetails, CatalogPlaylistDetails, RadioResponse, SearchResponse, SearchType, TrackDetails,
} from "@/lib/music/contracts";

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

export const catalog = {
  search: (q: string, type: SearchType = "all") => call<SearchResponse>({ op: "search", q, type }),
  track: (id: string) => call<TrackDetails>({ op: "track", id }),
  stream: (id: string, codec?: "opus" | "aac") =>
    call<CatalogAudioStream>({ op: "stream", id, ...(codec ? { codec } : {}) }),
  radio: (id: string, k = 25) => call<RadioResponse>({ op: "radio", id, k }),
  album: (id: string) => call<AlbumDetails>({ op: "album", id }),
  artist: (id: string) => call<ArtistDetails>({ op: "artist", id }),
  playlist: (id: string) => call<CatalogPlaylistDetails>({ op: "playlist", id }),
};
