import { pickBestCandidate, syncOfLrc, type LyricsCandidate, type LyricsSync } from "./chain";

export interface LyricsQuery {
  title: string;
  artist: string;
  album?: string | undefined;
  durationMs?: number | undefined;
}

export interface LyricsFetch {
  provider: "lrcmux" | "lrclib" | "lyrics.ovh";
  sync: LyricsSync;
  format: "lrc" | "plain";
  content: string;
}

const USER_AGENT = "Marea/1.0 (+https://marea.flufyy.workers.dev)";

// LRCMux aggregates Deezer, KuGou and YouTube Music and answers with enhanced
// LRC, so a single request can carry word timings instead of line timings.
async function fromLrcmux(data: LyricsQuery): Promise<LyricsCandidate | null> {
  if (!data.artist) return null;
  const params = new URLSearchParams({
    artist: data.artist,
    title: data.title,
    format: "lrc",
    level: "word",
  });
  if (data.album) params.set("album", data.album);
  if (data.durationMs) params.set("duration", String(Math.round(data.durationMs / 1000)));
  try {
    const response = await fetch(`https://api.lrcmux.dev/get?${params.toString()}`, {
      headers: { Accept: "text/plain", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(9_000),
    });
    if (!response.ok) return null;
    const content = (await response.text()).trim();
    if (!content) return null;
    return { provider: "lrcmux", sync: syncOfLrc(content), content };
  } catch {
    return null;
  }
}

// LRCLIB is a community index with curated LRC. Its duration check is strict
// (±2 s), which is why the caller retries without a duration.
async function fromLrclib(data: LyricsQuery): Promise<LyricsCandidate | null> {
  const params = new URLSearchParams({ track_name: data.title });
  if (data.artist) params.set("artist_name", data.artist);
  if (data.album) params.set("album_name", data.album);
  if (data.durationMs) params.set("duration", String(Math.round(data.durationMs / 1000)));
  // `get` needs both title and artist; without an artist, search is the only path.
  const endpoint = data.artist ? "get" : "search";
  try {
    const response = await fetch(`https://lrclib.net/api/${endpoint}?${params.toString()}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as unknown;
    const record = Array.isArray(body) ? body[0] : body;
    if (!record || typeof record !== "object") return null;
    const { syncedLyrics, plainLyrics, instrumental } = record as {
      syncedLyrics?: unknown;
      plainLyrics?: unknown;
      instrumental?: unknown;
    };
    if (instrumental === true) return null;
    const synced = typeof syncedLyrics === "string" ? syncedLyrics.trim() : "";
    if (synced) return { provider: "lrclib", sync: syncOfLrc(synced), content: synced };
    const plain = typeof plainLyrics === "string" ? plainLyrics.trim() : "";
    if (plain) return { provider: "lrclib", sync: "plain", content: plain };
    return null;
  } catch {
    return null;
  }
}

// Last resort: plain text only, but it covers releases the other two miss.
async function fromLyricsOvh(data: LyricsQuery): Promise<LyricsCandidate | null> {
  const primaryArtist = data.artist.split(",")[0]?.trim() ?? "";
  if (!primaryArtist) return null;
  try {
    const response = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(data.title)}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8_000) },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { lyrics?: unknown };
    const plain = typeof body.lyrics === "string" ? body.lyrics.trim() : "";
    return plain ? { provider: "lyrics.ovh", sync: "plain", content: plain } : null;
  } catch {
    return null;
  }
}

// The player asks again every time a track is reopened, and title variants make
// several lookups for the same song. A short per-isolate cache keeps that off
// the providers without ever serving stale lyrics for long.
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_LIMIT = 200;
const cache = new Map<string, { at: number; value: LyricsFetch | null }>();

function cacheKey(data: LyricsQuery): string {
  return [
    data.title,
    data.artist,
    data.album ?? "",
    data.durationMs ? String(Math.round(data.durationMs / 1000)) : "",
  ]
    .map((part) => part.trim().toLowerCase())
    .join("|");
}

function remember(key: string, value: LyricsFetch | null): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

// Both synced sources are asked at once; the caller waits for the better one
// instead of paying for two sequential round trips.
async function fetchLyrics(data: LyricsQuery): Promise<LyricsFetch | null> {
  const [lrcmux, lrclib] = await Promise.all([fromLrcmux(data), fromLrclib(data)]);
  const best = pickBestCandidate([lrclib, lrcmux]);
  if (best) {
    return {
      provider: best.provider,
      sync: best.sync,
      format: best.sync === "plain" ? "plain" : "lrc",
      content: best.content,
    };
  }
  const fallback = await fromLyricsOvh(data);
  return fallback ? { ...fallback, format: "plain" } : null;
}

export async function lookupLyrics(data: LyricsQuery): Promise<LyricsFetch | null> {
  const key = cacheKey(data);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await fetchLyrics(data);
  remember(key, value);
  return value;
}
