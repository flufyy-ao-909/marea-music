import {
  artistMatchScore,
  pickBestCandidate,
  syncOfLrc,
  titleMatchScore,
  type LyricsCandidate,
  type LyricsSync,
} from "./chain";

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

// LRCMux labels the matched file as `Artist - Title.lrc` in the response, which
// tells us whether the match really belongs to the track we asked for.
function lrcmuxMatches(data: LyricsQuery, disposition: string | null): boolean {
  if (!disposition) return true;
  const raw = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(disposition)?.[1];
  if (!raw) return true;
  let filename = raw;
  try {
    filename = decodeURIComponent(raw);
  } catch {
    // Keep the raw filename when it is not URL encoded.
  }
  const base = filename.replace(/\.[a-z0-9]+$/i, "").trim();
  const cut = base.indexOf(" - ");
  if (cut <= 0) return true;
  const artist = base.slice(0, cut).trim();
  const title = base.slice(cut + 3).trim();
  if (data.artist && artistMatchScore(data.artist, artist) < 0.6) return false;
  if (titleMatchScore(data.title, title) < 0.6) return false;
  return true;
}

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
    if (!lrcmuxMatches(data, response.headers.get("content-disposition"))) {
      void response.body?.cancel().catch(() => undefined);
      return null;
    }
    const content = (await response.text()).trim();
    if (!content) return null;
    return { provider: "lrcmux", sync: syncOfLrc(content), content };
  } catch {
    return null;
  }
}

interface LrclibRecord {
  trackName?: unknown;
  artistName?: unknown;
  duration?: unknown;
  syncedLyrics?: unknown;
  plainLyrics?: unknown;
  instrumental?: unknown;
}

// A candidate only counts when its title and artist match the track; duration
// separates the album version from a live take or a remix. Returns null when
// the record belongs to another song.
function lrclibMatch(record: LrclibRecord, data: LyricsQuery): number | null {
  const title = titleMatchScore(data.title, String(record.trackName ?? ""));
  if (title < 0.6) return null;
  const duration = Number(record.duration);
  const hasDuration = Number.isFinite(duration) && duration > 0;
  let artist = 0;
  if (data.artist) {
    artist = artistMatchScore(data.artist, String(record.artistName ?? ""));
    if (artist < 0.6) return null;
  } else if (
    !data.durationMs ||
    !hasDuration ||
    Math.abs(duration * 1000 - data.durationMs) > 4_000
  ) {
    // Matching by title alone brings in any song with the same name.
    return null;
  }
  let durationScore = 0.6;
  if (data.durationMs && hasDuration) {
    const diff = Math.abs(duration * 1000 - data.durationMs);
    if (diff > 25_000) return null;
    durationScore =
      diff <= 2_000
        ? 1
        : diff <= 5_000
          ? 0.85
          : diff <= 10_000
            ? 0.6
            : diff <= 18_000
              ? 0.35
              : 0.15;
  }
  const score = data.artist
    ? title * 40 + artist * 35 + durationScore * 25
    : title * 50 + durationScore * 50;
  return Math.round(score);
}

function pickLrclibRecord(records: unknown, data: LyricsQuery): LyricsCandidate | null {
  if (!Array.isArray(records)) return null;
  let best: LyricsCandidate | null = null;
  let bestRank = -1;
  for (const value of records) {
    if (!value || typeof value !== "object") continue;
    const record = value as LrclibRecord;
    if (record.instrumental === true) continue;
    const synced = typeof record.syncedLyrics === "string" ? record.syncedLyrics.trim() : "";
    const plain = typeof record.plainLyrics === "string" ? record.plainLyrics.trim() : "";
    const content = synced || plain;
    if (!content) continue;
    const match = lrclibMatch(record, data);
    if (match === null) continue;
    const rank = match + (synced ? 8 : 0);
    if (rank <= bestRank) continue;
    bestRank = rank;
    best = {
      provider: "lrclib",
      sync: synced ? syncOfLrc(synced) : "plain",
      content,
    };
  }
  return best;
}

// LRCLIB is a community index with curated LRC. Search returns every version of
// the title; the track's title, artist and duration choose the right one.
async function fromLrclib(data: LyricsQuery): Promise<LyricsCandidate | null> {
  const params = new URLSearchParams({ track_name: data.title });
  if (data.artist) params.set("artist_name", data.artist);
  try {
    const response = await fetch(`https://lrclib.net/api/search?${params.toString()}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    return pickLrclibRecord(await response.json(), data);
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
