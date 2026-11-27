// Marea builds "Descubrimiento de hoy" from real releases instead of YouTube
// Music's editorial results, which are full of compilations and AI uploads.
//
// Songs come from Deezer's public catalog (charts, the artists related to what
// the listener plays, and the styles they picked), are filtered for quality and
// then matched to the playable YouTube Music catalog.
import type { Track } from "@/lib/music/contracts";
import { dedupeTracks, isLowQualityTrack } from "@/lib/music/quality";
import { searchRaw } from "./innertube/innertubeSearch";
import { matchesQueryWell } from "./innertube/innertubeSearchRanking";
import { innertubeCatalog } from "./innertube/innertubeCatalog";

export interface DiscoverySong {
  title: string;
  artist: string;
  coverUrl?: string;
  durationMs?: number;
}

export interface DiscoveryResult {
  source: "taste" | "charts";
  items: Track[];
}

export interface DiscoveryOptions {
  /** Artists the listener likes, from taste settings and playback. */
  artists?: string[] | undefined;
  /** Deezer genre ids the listener picked while signing up. */
  genres?: string[] | undefined;
  /** Track ids used for the radio fallback when Deezer is unreachable. */
  seeds?: string[] | undefined;
  limit?: number | undefined;
  signal?: AbortSignal | undefined;
}

const DEEZER = "https://api.deezer.com";
const TIMEOUT_MS = 7_000;
const CACHE_TTL_MS = 45 * 60_000;
const MAX_CANDIDATES = 16;

const cache = new Map<string, { at: number; value: unknown }>();

async function deezer<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${DEEZER}${path}`, {
      headers: { accept: "application/json" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as T;
    if (cache.size > 200) cache.clear();
    cache.set(path, { at: Date.now(), value: data });
    return data;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function songFrom(raw: unknown): DiscoverySong | null {
  const item = asRecord(raw);
  if (!item) return null;
  const title = typeof item["title"] === "string" ? item["title"].trim() : "";
  const artist = asRecord(item["artist"]);
  const artistName = typeof artist?.["name"] === "string" ? artist["name"].trim() : "";
  if (!title || !artistName) return null;
  const album = asRecord(item["album"]);
  const cover =
    typeof album?.["cover_big"] === "string"
      ? album["cover_big"]
      : typeof album?.["cover_medium"] === "string"
        ? album["cover_medium"]
        : undefined;
  return {
    title,
    artist: artistName,
    ...(cover ? { coverUrl: cover } : {}),
    ...(typeof item["duration"] === "number" ? { durationMs: item["duration"] * 1000 } : {}),
  };
}

/** The Deezer lists all put their results under `data`. */
function songsOf(body: unknown): DiscoverySong[] {
  return asArray(asRecord(body)?.["data"]).flatMap((raw) => {
    const song = songFrom(raw);
    return song ? [song] : [];
  });
}

function songKey(song: DiscoverySong): string {
  return `${song.artist} ${song.title}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function uniqueSongs(songs: DiscoverySong[]): DiscoverySong[] {
  const seen = new Set<string>();
  const out: DiscoverySong[] = [];
  for (const song of songs) {
    const key = songKey(song);
    if (!key || seen.has(key)) continue;
    if (isLowQualityTrack({ title: song.title, artists: song.artist })) continue;
    seen.add(key);
    out.push(song);
  }
  return out;
}

/** Round-robins the groups so every seed shows up instead of only the first. */
function interleave(groups: DiscoverySong[][]): DiscoverySong[] {
  const out: DiscoverySong[] = [];
  const longest = Math.max(0, ...groups.map((group) => group.length));
  for (let index = 0; index < longest; index++) {
    for (const group of groups) {
      const song = group[index];
      if (song) out.push(song);
    }
  }
  return out;
}

async function chartSongs(signal?: AbortSignal): Promise<DiscoverySong[]> {
  return songsOf(await deezer<unknown>("/chart/0/tracks?limit=25", signal));
}

async function genreSongs(genres: string[], signal?: AbortSignal): Promise<DiscoverySong[]> {
  const groups = await Promise.all(
    genres
      .slice(0, 3)
      .map((genre) =>
        deezer<unknown>(`/chart/${encodeURIComponent(genre)}/tracks?limit=6`, signal).then(songsOf),
      ),
  );
  return interleave(groups);
}

/** Songs by the artists Deezer relates to a seed artist. */
async function relatedSongs(name: string, signal?: AbortSignal): Promise<DiscoverySong[]> {
  const search = await deezer<unknown>(
    `/search/artist?q=${encodeURIComponent(name)}&limit=1`,
    signal,
  );
  const id = asRecord(asArray(asRecord(search)?.["data"])[0])?.["id"];
  if (typeof id !== "number") return [];

  const related = await deezer<unknown>(`/artist/${id}/related?limit=4`, signal);
  const relatedIds = asArray(asRecord(related)?.["data"])
    .flatMap((entry) => {
      const relatedId = asRecord(entry)?.["id"];
      return typeof relatedId === "number" ? [relatedId] : [];
    })
    .slice(0, 3);

  const groups = await Promise.all(
    relatedIds.map((relatedId) =>
      deezer<unknown>(`/artist/${relatedId}/top?limit=3`, signal).then(songsOf),
    ),
  );
  return interleave(groups);
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R | null>,
): Promise<R[]> {
  const results: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      const item = items[index];
      if (item === undefined) continue;
      try {
        results[index] = await mapper(item);
      } catch {
        results[index] = null;
      }
    }
  });
  await Promise.all(workers);
  return results.filter((value): value is R => value !== null);
}

/** Finds the playable YouTube Music version of a Deezer song. */
async function resolveSong(song: DiscoverySong, signal?: AbortSignal): Promise<Track | null> {
  const query = `${song.artist} ${song.title}`;
  const results = await searchRaw(query, "track", signal);
  for (const item of results) {
    if (item.type !== "track" || isLowQualityTrack(item)) continue;
    if (
      !matchesQueryWell(
        query,
        item.title,
        item.artists.map((artist) => artist.name),
      )
    )
      continue;
    const { type: _type, viewer: _viewer, ...track } = item;
    return track;
  }
  return null;
}

/**
 * Personalised discovery: songs by artists related to the listener's own music
 * and by artists of the styles they picked, topped up with today's chart. Falls
 * back to radio around their own tracks when the external catalog is unreachable.
 */
export async function discoveryTracks(options: DiscoveryOptions = {}): Promise<DiscoveryResult> {
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 20);
  const signal = options.signal;
  const artists = (options.artists ?? []).filter(Boolean).slice(0, 2);
  const genres = options.genres ?? [];

  const taste = artists.length
    ? interleave(await Promise.all(artists.map((name) => relatedSongs(name, signal))))
    : [];
  let candidates = uniqueSongs(taste);

  // The listener's styles season the mix; the chart keeps it full when there is
  // no taste to go on yet.
  if (candidates.length < MAX_CANDIDATES && genres.length) {
    candidates = uniqueSongs([...candidates, ...(await genreSongs(genres, signal))]);
  }
  if (candidates.length < MAX_CANDIDATES) {
    candidates = uniqueSongs([...candidates, ...(await chartSongs(signal))]);
  }

  const resolved = dedupeTracks(
    await mapLimit(candidates.slice(0, MAX_CANDIDATES), 4, (song) => resolveSong(song, signal)),
  );

  if (resolved.length < limit) {
    const seeds = (options.seeds ?? []).slice(0, 2);
    const radio = await mapLimit(seeds, 2, async (seed) => {
      const response = await innertubeCatalog.getRadio(seed, {
        k: 12,
        ...(signal ? { signal } : {}),
      });
      return response.items.filter((track) => !isLowQualityTrack(track));
    });
    for (const track of radio.flat()) {
      if (resolved.length >= limit) break;
      if (resolved.some((item) => item.id === track.id)) continue;
      resolved.push(track);
    }
  }

  return { source: taste.length ? "taste" : "charts", items: resolved.slice(0, limit) };
}
