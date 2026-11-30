import { describe, expect, it } from "vitest";
import { hasWordSync, pickBestCandidate, syncOfLrc, betterLyrics } from "./chain";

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

  it("keeps the better of two lookup attempts", () => {
    const line = { lines: [], provider: "lrclib" as const, sync: "line" as const };
    const word = { lines: [], provider: "lrcmux" as const, sync: "word" as const };
    expect(betterLyrics(line, word)).toBe(word);
    expect(betterLyrics(word, line)).toBe(word);
    expect(betterLyrics(null, line)).toBe(line);
  });
});
