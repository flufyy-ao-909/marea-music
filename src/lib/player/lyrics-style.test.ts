import { afterEach, describe, expect, it } from "vitest";
import { getLyricsStyle, loadLyricsStyle, setLyricsStyle } from "./lyrics-style";

const KEY = "marea_lyrics_style";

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

  it("keeps a current neon, aurora or retro choice", () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "neon", version: 3 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("neon");
    localStorage.setItem(KEY, JSON.stringify({ mode: "aurora", version: 3 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("aurora");
    localStorage.setItem(KEY, JSON.stringify({ mode: "retro", version: 3 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("retro");
  });

  it("keeps a deliberate minimal choice made with the current version", () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "minimal", version: 3 }));
    loadLyricsStyle();
    expect(getLyricsStyle().mode).toBe("minimal");
  });
});
