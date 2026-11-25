import { afterEach, describe, expect, it } from "vitest";
import { getLyricsStyle, loadLyricsStyle, setLyricsStyle } from "./lyrics-style";

const KEY = "liner_lyrics_style";

afterEach(() => {
  localStorage.removeItem(KEY);
  setLyricsStyle({
    mode: "effects",
    blur: true,
    animatedBackground: true,
    fontScale: 1,
    offsetMs: 0,
  });
});

describe("lyrics style defaults", () => {
  it("migrates the previous default to the effects mode", () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "default", version: 1 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("effects");
  });

  it("migrates old minimal styles once so the new look is visible", () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "minimal", version: 1 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("effects");
    expect(getLyricsStyle().blur).toBe(true);
  });

  it("keeps a deliberate choice made with the current version", () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "minimal", version: 2 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("minimal");
  });
});
