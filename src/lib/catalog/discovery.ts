// Marea builds "Descubrimiento de hoy" from real releases instead of YouTube
// Music's editorial results, which are full of compilations and AI uploads.
//
// Songs come from Deezer's public catalog (charts, and the artists related to
// what the listener actually plays), are filtered for quality and then matched
// to the playable YouTube Music catalog.
import type { Track } from "@/lib/music/contracts";
import { isLowQualityTrack } from "@/lib/music/quality";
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
  source: "taste" | "charts" | "radio";
  items: Track[];
}

export interface DiscoveryOptions {
  artists?: string[] | undefined;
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
  const key = path;
  const hit = cache.get(key);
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
    cache.set(key, { at: Date.now(), value: data });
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

function deezerSong(raw: unknown): DiscoverySong | null {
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
  const duration = typeof item["duration"] === "number" ? item["duration"] * 1000 : undefined;
  return {
    title,
    artist: artistName,
    ...(cover ? { coverUrl: cover } : {}),
    ...(duration ? { durationMs: duration } : {}),
  };
}

function songKey(song: DiscoverySong): string {
  return `${song.artist} ${song.title}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function dedupeSongs(songs: DiscoverySong[]): DiscoverySong[] {
  const seen = new Set<string>();
  return songs.filter((song) => {
    const key = songKey(song);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return !isLowQualityTrack(song);
  });
}

async function chartSongs(signal?: AbortSignal): Promise<DiscoverySong[]> {
  const data = asRecord(await deezer<unknown>("/chart/0/tracks?limit=25", signal));
  return asArray(data?.["data"])
    .map(deezerSong)
    .filter((song): song is DiscoverySong => song !== null);
}

async function relatedArtists(name: string, signal?: AbortSignal): Promise<DiscoverySong[]> {
  const search = asRecord(
    await deezer<unknown>(`/search/artist?q=${encodeURIComponent(name)}&limit=1`, signal),
  );
  const artist = asArray(search?.["data"])
    .map(asRecord)
    .find((entry): entry is Record<string, unknown> => Boolean(entry));
  const id = artist?.["id"];
  if (typeof id !== "number") return [];

  const related = asRecord(await deezer<unknown>(`/artist/${id}/related?limit=4`, signal));
  const relatedIds = asArray(related?.["data"])
    .map(asRecord)
    .flatMap((entry) => (typeof entry?.["id"] === "number" ? [entry["id"]] : []))
    .slice(0, 3);

  const tops = await Promise.all(
    relatedIds.map((relatedId) =>
      deezer<unknown>(`/artist/${relatedId}/top?limit=3`, signal).then((body) =>
        asArray(asRecord(body)?.["data"])
          .map(deezerSong)
          .filter((song): song is DiscoverySong => song !== null),
      ),
    ),
  );
  return tops.flat();
}

async function tasteSongs(artists: string[], signal?: AbortSignal): Promise<DiscoverySong[]> {
  const names = [...new Set(artists.map((name) => name.trim()).filter(Boolean))].slice(0, 2);
  const groups = await Promise.all(names.map((name) => relatedArtists(name, signal)));
  // Interleave so both seed artists are represented.
  const merged: DiscoverySong[] = [];
  const longest = Math.max(0, ...groups.map((group) => group.length));
  for (let index = 0; index < longest; index++) {
    for (const group of groups) {
      const song = group[index];
      if (song) merged.push(song);
    }
  }
  return merged;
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

async function resolveSong(song: DiscoverySong, signal?: AbortSignal): Promise<Track | null> {
  const query = `${song.artist} ${song.title}`;
  const results = await searchRaw(query, "track", signal);
  for (const item of results) {
    if (item.type !== "track") continue;
    if (item.durationMs && item.durationMs > 9 * 60_000) continue;
    if (isLowQualityTrack(item)) continue;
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
 * Personalised discovery: songs by artists related to the listener's own music,
 * topped up with today's chart. Falls back to radio around their own tracks when
 * the external catalog is unreachable.
 */
export async function discoveryTracks(options: DiscoveryOptions = {}): Promise<DiscoveryResult> {
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 20);
  const signal = options.signal;
  const artists = (options.artists ?? []).filter(Boolean);

  const taste = artists.length ? await tasteSongs(artists, signal) : [];
  let candidates = dedupeSongs(taste);

  if (candidates.length < MAX_CANDIDATES) {
    candidates = dedupeSongs([...candidates, ...(await chartSongs(signal))]);
  }
  candidates = candidates.slice(0, MAX_CANDIDATES);

  const resolved = dedupeTracksById(
    await mapLimit(candidates, 4, (song) => resolveSong(song, signal)),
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
    const extra = radio.flat().filter((track) => !isLowQualityTrack(track));
    for (const track of extra) {
      if (resolved.length >= limit) break;
      if (resolved.some((item) => item.id === track.id)) continue;
      resolved.push(track);
    }
  }

  return {
    source: artists.length ? (taste.length ? "taste" : "charts") : "charts",
    items: resolved.slice(0, limit),
  };
}

function dedupeTracksById(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    if (!track.id || seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
}
