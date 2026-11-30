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
}

export const LYRICS_PROVIDER_LABELS: Record<LyricsProvider, string> = {
  lrcmux: "LRCMux",
  lrclib: "LRCLIB",
  "lyrics.ovh": "lyrics.ovh",
};

// A sync level is what decides between karaoke and a static sheet, so it
// outranks which provider happened to answer first.
export const SYNC_RANK: Record<LyricsSync, number> = {
  plain: 0,
  line: 1,
  word: 2,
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

export function betterLyrics(a: LyricsResult | null, b: LyricsResult | null): LyricsResult | null {
  if (!a) return b;
  if (!b) return a;
  return SYNC_RANK[b.sync] > SYNC_RANK[a.sync] ? b : a;
}
