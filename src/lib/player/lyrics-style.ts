import { useSyncExternalStore } from "react";

export type LyricsMode = "effects" | "default" | "minimal" | "neon" | "retro" | "aurora";

export interface LyricsStyle {
  mode: LyricsMode;
  blur: boolean;
  animatedBackground: boolean;
  fontScale: number;
  offsetMs: number;
}

export const LYRICS_MODE_ORDER: LyricsMode[] = [
  "effects",
  "neon",
  "aurora",
  "retro",
  "default",
  "minimal",
];

export const LYRICS_MODE_LABELS: Record<LyricsMode, { name: string; hint: string }> = {
  effects: { name: "Marea", hint: "Color de portada y pulso" },
  neon: { name: "Neón", hint: "Brillo de club y contorno" },
  aurora: { name: "Aurora", hint: "Degradado suave en movimiento" },
  retro: { name: "Retro", hint: "Monitor antiguo y monoespaciada" },
  default: { name: "Limpio", hint: "Blanco directo, sin color" },
  minimal: { name: "Minimal", hint: "Solo tipografía, sin efectos" },
};

const STORAGE_KEY = "marea_lyrics_style";
const STYLE_VERSION = 3;
const MODES = new Set<LyricsMode>(LYRICS_MODE_ORDER);

const initial: LyricsStyle = {
  mode: "effects",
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

function isMode(value: unknown): value is LyricsMode {
  return typeof value === "string" && MODES.has(value as LyricsMode);
}

export function getLyricsStyle(): LyricsStyle {
  return state;
}

export function setLyricsStyle(patch: Partial<LyricsStyle>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: STYLE_VERSION }));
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
    const savedMode = isMode(saved["mode"]) ? saved["mode"] : initial.mode;
    const isFirstRun = saved["version"] !== STYLE_VERSION;
    state = {
      mode: isFirstRun ? initial.mode : savedMode,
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
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: STYLE_VERSION }));
    } catch {
      // Ignore storage failures; the in-memory style is still valid.
    }
    listeners.forEach((listener) => listener());
  } catch {
    // Ignore malformed preferences.
  }
}
