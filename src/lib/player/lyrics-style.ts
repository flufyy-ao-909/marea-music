import { useSyncExternalStore } from "react";

export type LyricsMode =
  "effects" | "karaoke" | "default" | "minimal" | "neon" | "retro" | "aurora" | "vapor" | "cine";

export type LyricsFont = "montserrat" | "grotesk" | "sora" | "syne" | "unbounded" | "serif";

export type LyricsWordStyle = "total" | "fill" | "glow" | "pop";

export interface LyricsStyle {
  mode: LyricsMode;
  font: LyricsFont;
  wordStyle: LyricsWordStyle;
  blur: boolean;
  animatedBackground: boolean;
  fontScale: number;
  offsetMs: number;
}

export const LYRICS_MODE_ORDER: LyricsMode[] = [
  "effects",
  "karaoke",
  "neon",
  "aurora",
  "vapor",
  "cine",
  "retro",
  "default",
  "minimal",
];

export const LYRICS_MODE_LABELS: Record<LyricsMode, { name: string; hint: string }> = {
  effects: { name: "Marea", hint: "Color de portada y pulso" },
  karaoke: { name: "Karaoke", hint: "Línea grande y palabra a palabra" },
  neon: { name: "Neón", hint: "Brillo de club y contorno" },
  aurora: { name: "Aurora", hint: "Degradado suave en movimiento" },
  vapor: { name: "Vapor", hint: "Cromado rosa y cian" },
  cine: { name: "Cine", hint: "Blanco de sala, muy limpio" },
  retro: { name: "Retro", hint: "Monitor antiguo y monoespaciada" },
  default: { name: "Limpio", hint: "Blanco directo, sin color" },
  minimal: { name: "Minimal", hint: "Solo tipografía, sin efectos" },
};

export const LYRICS_FONT_ORDER: LyricsFont[] = [
  "montserrat",
  "grotesk",
  "sora",
  "syne",
  "unbounded",
  "serif",
];

export const LYRICS_FONT_LABELS: Record<LyricsFont, { name: string; hint: string; stack: string }> =
  {
    montserrat: {
      name: "Montserrat",
      hint: "Redonda y neutra",
      stack: '"Montserrat Variable", Montserrat, ui-sans-serif, sans-serif',
    },
    grotesk: {
      name: "Grotesk",
      hint: "Técnica, algo estrecha",
      stack: '"Space Grotesk Variable", "Inter Variable", ui-sans-serif, sans-serif',
    },
    sora: {
      name: "Sora",
      hint: "Geométrica y limpia",
      stack: '"Sora Variable", "Inter Variable", ui-sans-serif, sans-serif',
    },
    syne: {
      name: "Syne",
      hint: "Ancha, con carácter",
      stack: '"Syne Variable", "Inter Variable", ui-sans-serif, sans-serif',
    },
    unbounded: {
      name: "Unbounded",
      hint: "Redonda, muy display",
      stack: '"Unbounded Variable", "Inter Variable", ui-sans-serif, sans-serif',
    },
    serif: {
      name: "Serif",
      hint: "Editorial, tipo revista",
      stack: '"Instrument Serif", "Times New Roman", serif',
    },
  };

export const LYRICS_WORD_ORDER: LyricsWordStyle[] = ["total", "fill", "glow", "pop"];

export const LYRICS_WORD_LABELS: Record<LyricsWordStyle, { name: string; hint: string }> = {
  total: { name: "Todo", hint: "Barrido, brillo y salto" },
  fill: { name: "Barrido", hint: "Se enciende palabra a palabra" },
  glow: { name: "Brillo", hint: "Halo en la palabra actual" },
  pop: { name: "Salto", hint: "Cada palabra entra con golpe" },
};

const STORAGE_KEY = "marea_lyrics_style";
const STYLE_VERSION = 3;
const MODES = new Set<LyricsMode>(LYRICS_MODE_ORDER);
const FONTS = new Set<LyricsFont>(LYRICS_FONT_ORDER);
const WORD_STYLES = new Set<LyricsWordStyle>(LYRICS_WORD_ORDER);

const initial: LyricsStyle = {
  mode: "effects",
  font: "montserrat",
  wordStyle: "total",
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

function isFont(value: unknown): value is LyricsFont {
  return typeof value === "string" && FONTS.has(value as LyricsFont);
}

function isWordStyle(value: unknown): value is LyricsWordStyle {
  return typeof value === "string" && WORD_STYLES.has(value as LyricsWordStyle);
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
      // A saved style from before the font picker simply keeps the default face.
      font: isFont(saved["font"]) ? saved["font"] : initial.font,
      wordStyle: isWordStyle(saved["wordStyle"]) ? saved["wordStyle"] : initial.wordStyle,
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
