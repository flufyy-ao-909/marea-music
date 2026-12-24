import { describe, expect, it } from "vitest";
import type { LyricLine } from "@/lib/player/lyrics";
import {
  artistMatchScore,
  betterLyrics,
  hasWordSync,
  makeLyricsResult,
  pickBestCandidate,
  scoreLyrics,
  syncOfLrc,
  titleMatchScore,
} from "./chain";

function synced(from: number, to: number, step: number, words = false): LyricLine[] {
  const lines: LyricLine[] = [];
  for (let time = from; time <= to; time += step) {
    lines.push({
      timeMs: time,
      text: "una línea de la canción",
      ...(words
        ? { words: [{ timeMs: time, endMs: time + step, text: "una línea de la canción " }] }
        : {}),
    });
  }
  return lines;
}

const TRACK = 200_000;

describe("lyrics provider chain", () => {
  it("prefers word timings over curated line sync", () => {
    const best = pickBestCandidate([
      { provider: "lrclib", sync: "line", content: "[00:01.00]hola" },
      {
        provider: "lrcmux",
        sync: "word",
        content: "[00:01.00]<00:01.00>hola <00:01.40>mundo",
      },
    ]);
    expect(best?.provider).toBe("lrcmux");
  });

  it("falls back to the tidier provider when both are line synced", () => {
    const best = pickBestCandidate([
      { provider: "lrcmux", sync: "line", content: "[00:01.00]hola" },
      { provider: "lrclib", sync: "line", content: "[00:01.00]hola" },
    ]);
    expect(best?.provider).toBe("lrclib");
  });

  it("ignores empty candidates", () => {
    expect(pickBestCandidate([null, { provider: "lrclib", sync: "plain", content: "  " }])).toBe(
      null,
    );
  });

  it("detects enhanced LRC word tags", () => {
    expect(hasWordSync("[00:12.00]<00:12.00>Hola <00:12.60>mundo")).toBe(true);
    expect(hasWordSync("[00:12.00]Hola mundo")).toBe(false);
    expect(syncOfLrc("[00:12.00]Hola")).toBe("line");
    expect(syncOfLrc("Hola")).toBe("plain");
  });

  it("scores a complete word-synced sheet above a line-synced one", () => {
    const full = scoreLyrics({
      sync: "word",
      provider: "lrcmux",
      lines: synced(5_000, TRACK - 5_000, 5_000, true),
      trackDurationMs: TRACK,
    });
    const lineOnly = scoreLyrics({
      sync: "line",
      provider: "lrclib",
      lines: synced(5_000, TRACK - 5_000, 5_000),
      trackDurationMs: TRACK,
    });
    expect(full).toBeGreaterThan(lineOnly);
  });

  it("punishes a sheet that stops halfway through the track", () => {
    const half = scoreLyrics({
      sync: "word",
      provider: "lrcmux",
      lines: synced(5_000, 80_000, 5_000, true),
      trackDurationMs: TRACK,
    });
    const full = scoreLyrics({
      sync: "word",
      provider: "lrcmux",
      lines: synced(5_000, TRACK - 5_000, 5_000, true),
      trackDurationMs: TRACK,
    });
    expect(half).toBeLessThan(full - 20);
  });

  it("punishes a longer edit that runs past the track", () => {
    const longer = scoreLyrics({
      sync: "line",
      provider: "lrclib",
      lines: synced(5_000, TRACK * 1.6, 5_000),
      trackDurationMs: TRACK,
    });
    const fitting = scoreLyrics({
      sync: "line",
      provider: "lrclib",
      lines: synced(5_000, TRACK - 5_000, 5_000),
      trackDurationMs: TRACK,
    });
    expect(longer).toBeLessThan(fitting);
  });

  it("punishes a stub with almost no lines", () => {
    const stub = scoreLyrics({
      sync: "line",
      provider: "lrclib",
      lines: synced(5_000, 15_000, 5_000),
      trackDurationMs: TRACK,
    });
    const dense = scoreLyrics({
      sync: "line",
      provider: "lrclib",
      lines: synced(5_000, TRACK - 5_000, 5_000),
      trackDurationMs: TRACK,
    });
    expect(stub).toBeLessThan(dense);
  });

  it("accepts an artist that adds collaborators and rejects a different act", () => {
    expect(artistMatchScore("Queen", "Queen, The Muppets")).toBeGreaterThanOrEqual(0.6);
    expect(artistMatchScore("Tame Impala", "Tame Impala")).toBe(1);
    expect(artistMatchScore("STELLA LEFTY", "Stella lefty")).toBe(1);
    expect(artistMatchScore("Queen at The Opera Original Cast", "Queen")).toBeLessThan(0.6);
    expect(artistMatchScore("Augustana", "Kenny Chesney")).toBeLessThan(0.6);
  });

  it("matches titles with edition text but not a longer different title", () => {
    expect(titleMatchScore("Dracula (feat. JENNIE)", "Dracula")).toBeGreaterThanOrEqual(0.6);
    expect(
      titleMatchScore("Bohemian Rhapsody", "Bohemian Rhapsody - Live at Wembley"),
    ).toBeGreaterThanOrEqual(0.6);
    expect(titleMatchScore("Hello", "Hello Goodbye")).toBe(0);
    expect(titleMatchScore("Boston", "Boston")).toBe(1);
  });

  it("keeps the higher scoring result between attempts", () => {
    const good = makeLyricsResult(
      synced(5_000, TRACK - 5_000, 5_000, true),
      "lrcmux",
      "word",
      TRACK,
    );
    const weak = makeLyricsResult(synced(5_000, 60_000, 5_000, true), "lrcmux", "word", TRACK);
    expect(betterLyrics(weak, good)).toBe(good);
    expect(betterLyrics(good, weak)).toBe(good);
    expect(betterLyrics(null, weak)).toBe(weak);
  });
});
