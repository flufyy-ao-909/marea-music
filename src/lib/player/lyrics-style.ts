import { useSyncExternalStore } from "react";

export type LyricsMode = "effects" | "default" | "minimal";

export interface LyricsStyle {
  mode: LyricsMode;
  blur: boolean;
  animatedBackground: boolean;
  fontScale: number;
  offsetMs: number;
}

export const LYRICS_MODE_ORDER: LyricsMode[] = ["effects", "default", "minimal"];

export const LYRICS_MODE_LABELS: Record<
  LyricsMode,
  { name: string; hint: string }
> = {
  effects: { name: "Efectos", hint: "Glow, color y movimiento" },
  default: { name: "Default", hint: "Equilibrado y legible" },
  minimal: { name: "Minimal", hint: "Solo tipografía limpia" },
};

const STORAGE_KEY = "liner_lyrics_style";
const initial: LyricsStyle = {
  mode: "default",
  blur: true,
  animatedBackground: true,
  fontScale: 1,
  offsetMs: 0,
};

let state: LyricsStyle = initial;
const listeners = new Set<() => void>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getLyricsStyle(): LyricsStyle {
  return state;
}

export function setLyricsStyle(patch: Partial<LyricsStyle>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in private mode; the session still works.
  }
}

export function subscribeLyricsStyle(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLyricsStyle(): LyricsStyle {
  return useSyncExternalStore(subscribeLyricsStyle, getLyricsStyle, getLyricsStyle);
}

export function loadLyricsStyle(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Record<string, unknown>;
    state = {
      mode:
        saved["mode"] === "effects" ||
        saved["mode"] === "default" ||
        saved["mode"] === "minimal"
          ? saved["mode"]
          : initial.mode,
      blur: saved["blur"] !== false,
      animatedBackground: saved["animatedBackground"] !== false,
      fontScale:
        typeof saved["fontScale"] === "number"
          ? clamp(saved["fontScale"], 0.85, 1.3)
          : initial.fontScale,
      offsetMs:
        typeof saved["offsetMs"] === "number"
          ? clamp(saved["offsetMs"], -2000, 2000)
          : initial.offsetMs,
    };
    listeners.forEach((listener) => listener());
  } catch {
    // Ignore malformed preferences.
  }
}
