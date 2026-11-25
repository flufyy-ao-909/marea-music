// Client-side track shape, adapted from tryliner/desktop src/shared/types/track.ts
// and src/shared/api/track.ts (toClientTrack).
import type { Track as ApiTrackBase, TrackAudioVariant, Cover } from "./contracts";
import { LINER_API } from "./api";

export interface TrackArtist {
  id?: string | undefined;
  name: string;
}

export interface Track {
  id: string;
  playlistItemId?: string | undefined;
  title: string;
  artists: string;
  artistId?: string | undefined;
  artistList?: TrackArtist[] | undefined;
  coverUrl: string;
  durationMs: number;
  explicit?: boolean | undefined;
  audioVariant?: TrackAudioVariant | undefined;
  album?: { id: string; title: string } | undefined;
}

export function mediaUrl(path: string | undefined | null): string {
  if (!path) return "";
  if (/^https?:\/\//.test(path)) return path;
  return LINER_API + (path.startsWith("/") ? path : `/${path}`);
}

export function coverOf(cover: Cover | string | undefined | null): string {
  if (!cover) return "";
  return mediaUrl(typeof cover === "string" ? cover : cover.url);
}

// Bigger artwork for heroes and the fullscreen player.
export function largeCover(url: string, size = 1200): string {
  if (!url) return url;
  if (/googleusercontent\.com|ggpht\.com/.test(url)) {
    return url.replace(/=w\d+-h\d+[^&]*$/, `=w${size}-h${size}-l90-rj`).replace(/=s\d+[^&]*$/, `=s${size}`);
  }
  if (/i\.ytimg\.com\/vi\//.test(url)) return url.replace(/\/(hq|mq|sd)?default\.jpg/, "/hqdefault.jpg");
  return url;
}

type Loose = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function toClientTrack(raw: unknown): Track {
  const source = (raw ?? {}) as Loose;
  let list: TrackArtist[] = [];
  const pick = (arr: unknown[]) =>
    arr.map((a) =>
      typeof a === "string" ? { name: a } : { id: str((a as Loose)["id"]), name: str((a as Loose)["name"]) },
    );
  if (Array.isArray(source["artistList"]) && source["artistList"].length) list = pick(source["artistList"]);
  else if (Array.isArray(source["artists"]) && source["artists"].length) list = pick(source["artists"]);
  else if (source["artist"] && typeof source["artist"] === "object")
    list = [{ id: str((source["artist"] as Loose)["id"]), name: str((source["artist"] as Loose)["name"]) }];
  else if (typeof source["artists"] === "string" && source["artists"].trim())
    list = source["artists"].split(",").map((name, i) => ({
      ...(i === 0 && str(source["artistId"]) ? { id: str(source["artistId"]) } : {}),
      name: name.trim(),
    }));
  else if (typeof source["artist"] === "string" && source["artist"].trim()) list = [{ name: source["artist"].trim() }];
  list = list.filter((a) => a.name);

  const artists =
    typeof source["artists"] === "string" ? source["artists"] : list.map((a) => a.name).join(", ");
  const artistId =
    list.find((a) => a.id && a.id !== "unknown")?.id ||
    (str(source["artistId"]) && source["artistId"] !== "unknown" ? str(source["artistId"]) : undefined);
  const cover = source["cover"] as Cover | string | undefined;
  const coverUrl = cover ? coverOf(cover) : str(source["coverUrl"]) || str(source["cover_url"]);
  const albumRaw = source["album"] as Loose | undefined;
  const album =
    albumRaw && typeof albumRaw === "object" && (albumRaw["id"] || albumRaw["title"])
      ? { id: str(albumRaw["id"]), title: str(albumRaw["title"]) }
      : undefined;
  const durationMs = Number(source["durationMs"] ?? source["duration_ms"] ?? 0) || 0;
  return {
    id: str(source["id"]),
    title: str(source["title"]) || "Sin título",
    artists: artists || "Artista desconocido",
    ...(list.length ? { artistList: list } : {}),
    ...(artistId ? { artistId } : {}),
    coverUrl,
    durationMs,
    ...(typeof source["explicit"] === "boolean" ? { explicit: source["explicit"] } : {}),
    ...(source["audioVariant"] ? { audioVariant: source["audioVariant"] as TrackAudioVariant } : {}),
    ...(album ? { album } : {}),
  };
}

// The snapshot Liner stores with a like / playlist entry (desktop: resolveSnapshot).
export function toSnapshot(track: Track): ApiTrackBase {
  const artists = (track.artistList?.length ? track.artistList : track.artists.split(",").map((name): TrackArtist => ({ name })))
    .map((a) => ({ id: a.id || "unknown", name: a.name.trim() }))
    .filter((a) => a.name);
  return {
    id: track.id,
    title: track.title,
    artists: artists.length ? artists : [{ id: "unknown", name: "Unknown Artist" }],
    durationMs: track.durationMs,
    ...(track.album && (track.album.id || track.album.title) ? { album: track.album } : {}),
    ...(track.coverUrl ? { cover: { url: track.coverUrl, width: 512, height: 512 } } : {}),
    ...(track.explicit !== undefined ? { explicit: track.explicit } : {}),
  };
}

export function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function formatTotal(tracks: Track[]): string {
  const ms = tracks.reduce((sum, t) => sum + (t.durationMs || 0), 0);
  const min = Math.round(ms / 60000);
  const count = `${tracks.length} ${tracks.length === 1 ? "canción" : "canciones"}`;
  if (!min) return count;
  return min >= 60 ? `${count} · ${Math.floor(min / 60)} h ${min % 60} min` : `${count} · ${min} min`;
}
