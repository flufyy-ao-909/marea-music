import { isSynced, parseLyrics } from "@/lib/player/lyrics";
import type { Track } from "@/lib/music/model";
import { betterLyrics, makeLyricsResult, type LyricsResult } from "./chain";
import { lyricsLookup } from "./lyrics.functions";

export const LYRICS_STALE_MS = 30 * 60_000;

// A word-synced sheet that fits the track scores 100 or more; a line-synced
// sheet that fits its duration scores around 60. Anything below is doubtful (a
// stub, a longer edit, a live take) and is worth trying another title form.
const GOOD_ENOUGH_SCORE = 55;

// The last attempt keeps the artist: asking by title alone returns any song
// with the same name (another artist's "Boston", "Hello" or "Dracula").
export function lyricsAttempts(track: Track): Array<{
  title: string;
  artist: string;
  album: string;
  durationMs: number | undefined;
}> {
  const artists =
    track.artistList?.map((artist) => artist.name.trim()).filter(Boolean) ??
    track.artists
      .split(",")
      .map((artist) => artist.trim())
      .filter(Boolean);
  const primary = artists[0] ?? "";
  const cleanTitle = track.title
    .replace(/\s*[([][^)\]]*[)\]]/g, "")
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit|version).*$/i, "")
    .trim();
  const album = track.album?.title ?? "";
  const baseTitle = track.title.split(/\s+[-–—]\s+/)[0]?.trim();
  const attempts = [
    { title: track.title, artist: primary, album, durationMs: track.durationMs },
    { title: track.title, artist: artists.join(", "), album: "", durationMs: track.durationMs },
    { title: cleanTitle || track.title, artist: primary, album: "", durationMs: undefined },
    {
      title: baseTitle || cleanTitle || track.title,
      artist: primary,
      album: "",
      durationMs: undefined,
    },
  ];
  const seen = new Set<string>();
  return attempts.filter((attempt) => {
    if (!attempt.artist && !attempt.durationMs) return false;
    const key = `${attempt.title.toLowerCase()}|${attempt.artist.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function lyricsQueryKey(track: Track) {
  return ["lyrics", track.id, track.title, track.artists, track.durationMs] as const;
}

// Reopening a song should not ask the providers again. The parsed sheet lives
// in localStorage for a week so the lyrics appear at once, even before the
// background refresh on a new visit to the app.
const STORAGE_KEY = "marea_lyrics_v1";
const STORAGE_LIMIT = 40;
const STORAGE_TTL_MS = 7 * 24 * 60 * 60_000;

interface StoredLyrics {
  at: number;
  result: LyricsResult;
}

function storageKey(track: Track): string {
  return [track.id, track.title, track.artists, track.durationMs].join("|").toLowerCase();
}

function readStore(): Record<string, StoredLyrics> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, StoredLyrics>)
      : {};
  } catch {
    return {};
  }
}

function readCachedLyrics(track: Track): LyricsResult | null {
  if (typeof localStorage === "undefined") return null;
  const entry = readStore()[storageKey(track)];
  if (!entry || typeof entry.at !== "number" || Date.now() - entry.at > STORAGE_TTL_MS) return null;
  const result = entry.result;
  if (!result || !Array.isArray(result.lines) || !result.lines.length) return null;
  if (!result.lines.every((line) => line && typeof line.text === "string")) return null;
  return result;
}

function cacheLyrics(track: Track, result: LyricsResult): void {
  if (typeof localStorage === "undefined" || !result.lines.length) return;
  try {
    const store = readStore();
    store[storageKey(track)] = { at: Date.now(), result };
    const keys = Object.keys(store);
    if (keys.length > STORAGE_LIMIT) {
      keys.sort((a, b) => (store[a]?.at ?? 0) - (store[b]?.at ?? 0));
      for (const key of keys.slice(0, keys.length - STORAGE_LIMIT)) delete store[key];
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Storage full or unavailable: the in-memory query cache still applies.
  }
}

export async function fetchLyrics(track: Track): Promise<LyricsResult | null> {
  const cached = readCachedLyrics(track);
  if (cached) return cached;
  let best: LyricsResult | null = null;
  // Metadata variants are tried in order, but never more than a handful: every
  // attempt asks two providers at once and providers rate-limit per client.
  for (const attempt of lyricsAttempts(track).slice(0, 4)) {
    try {
      const result = await lyricsLookup({
        data: {
          title: attempt.title,
          artist: attempt.artist,
          album: attempt.album,
          ...(attempt.durationMs ? { durationMs: attempt.durationMs } : {}),
        },
      });
      if (!result.ok || !result.content?.trim() || !result.format) continue;
      const lines = parseLyrics(result.format, result.content);
      if (!lines.some((line) => line.text.trim())) continue;
      const candidate = makeLyricsResult(
        lines,
        result.provider ?? "lrclib",
        result.sync ?? (isSynced(lines) ? "line" : "plain"),
        track.durationMs,
      );
      // A synced sheet that fits the track is good enough: later title variants
      // cannot improve it enough to justify another pair of provider calls.
      if (candidate.score >= GOOD_ENOUGH_SCORE) {
        cacheLyrics(track, candidate);
        return candidate;
      }
      best = betterLyrics(best, candidate);
    } catch {
      // Try the next metadata combination: providers index different title forms.
    }
  }
  if (best) cacheLyrics(track, best);
  return best;
}
