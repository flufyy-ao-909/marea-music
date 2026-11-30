import type { LyricLine } from "@/lib/player/lyrics";

export type LyricsSync = "word" | "line" | "plain";

export type LyricsProvider = "lrcmux" | "lrclib" | "lyrics.ovh";

export interface LyricsCandidate {
  provider: LyricsProvider;
  sync: LyricsSync;
  content: string;
}

export interface LyricsResult {
  lines: LyricLine[];
  provider: LyricsProvider;
  sync: LyricsSync;
  score: number;
}

export const LYRICS_PROVIDER_LABELS: Record<LyricsProvider, string> = {
  lrcmux: "LRCMux",
  lrclib: "LRCLIB",
  "lyrics.ovh": "lyrics.ovh",
};

// A sync level is what decides between karaoke and a static sheet, so it
// dominates the score; the rest breaks ties between two synced candidates.
export const SYNC_RANK: Record<LyricsSync, number> = {
  plain: 0,
  line: 1,
  word: 2,
};

const SYNC_BASE: Record<LyricsSync, number> = {
  word: 100,
  line: 60,
  plain: 25,
};

const PROVIDER_BONUS: Record<LyricsProvider, number> = {
  lrclib: 4,
  lrcmux: 1,
  "lyrics.ovh": -6,
};

// LRCMux hands back enhanced LRC (inline <mm:ss.xx> before each word) whenever
// the underlying catalogue has word timings.
export function hasWordSync(content: string): boolean {
  return /<\d+:\d+(?:\.\d+)?>/.test(content);
}

export function syncOfLrc(content: string): LyricsSync {
  if (hasWordSync(content)) return "word";
  return /\[\d+:\d+(?:\.\d+)?\]/.test(content) ? "line" : "plain";
}

const PROVIDER_ORDER: Record<LyricsProvider, number> = {
  lrclib: 0,
  lrcmux: 1,
  "lyrics.ovh": 2,
};

export function pickBestCandidate(
  candidates: Array<LyricsCandidate | null | undefined>,
): LyricsCandidate | null {
  const usable = candidates.filter((candidate): candidate is LyricsCandidate =>
    Boolean(candidate?.content.trim()),
  );
  if (!usable.length) return null;
  return usable.sort(
    (a, b) =>
      SYNC_RANK[b.sync] - SYNC_RANK[a.sync] ||
      PROVIDER_ORDER[a.provider] - PROVIDER_ORDER[b.provider],
  )[0]!;
}

// Provider matches are loose — a live take, a remix or a cover can come back
// under the same title. The parsed sheet tells us whether it fits the track:
// where it starts, how far into the song it reaches, and how dense it is.
export function scoreLyrics({
  sync,
  provider,
  lines,
  trackDurationMs,
}: {
  sync: LyricsSync;
  provider: LyricsProvider;
  lines: LyricLine[];
  trackDurationMs?: number | undefined;
}): number {
  if (!lines.length) return 0;
  let score = SYNC_BASE[sync] + PROVIDER_BONUS[provider];

  const timed = lines.filter((line) => line.timeMs !== null);
  const first = timed[0]?.timeMs ?? null;
  const last = timed.reduce((end, line) => {
    const value = line.endMs ?? line.timeMs ?? 0;
    return value > end ? value : end;
  }, 0);

  if (trackDurationMs && last > 0) {
    const ratio = last / trackDurationMs;
    // Real lyrics reach the end of the song; one that stops well before it is a
    // stub, a snippet or another version entirely.
    if (ratio < 0.75) score -= Math.min(50, (0.75 - ratio) * 160);
    // A sheet that keeps going after the track ended is a longer edit.
    if (ratio > 1.12) score -= Math.min(45, (ratio - 1.12) * 120);
  }

  if (trackDurationMs && first !== null && first > trackDurationMs * 0.45) {
    // The first line of a normal song never waits until the second half.
    score -= 12;
  }

  const span = last > 0 ? last : (trackDurationMs ?? 0);
  if (span > 0) {
    const perMinute = (lines.length / span) * 60_000;
    if (perMinute < 3) score -= 16;
    else if (perMinute > 45) score -= 8;
  }

  if (sync === "word") {
    const withWords = lines.filter((line) => line.words?.length).length;
    score += Math.min(12, (withWords / lines.length) * 12);
  }

  return Math.round(score);
}

export function makeLyricsResult(
  lines: LyricLine[],
  provider: LyricsProvider,
  sync: LyricsSync,
  trackDurationMs?: number | undefined,
): LyricsResult {
  return {
    lines,
    provider,
    sync,
    score: scoreLyrics({ sync, provider, lines, trackDurationMs }),
  };
}

export function betterLyrics(a: LyricsResult | null, b: LyricsResult | null): LyricsResult | null {
  if (!a) return b;
  if (!b) return a;
  return b.score > a.score ? b : a;
}
