import { useSyncExternalStore } from "react";
import { FLAT_EQ, normalizeEqCustomPresets, normalizeEqGains, type EqCustomPreset } from "./equalizer";
import type { Track } from "@/lib/liner/model";

export type RepeatMode = "off" | "all" | "one";
export type PlaybackSource = "liner" | "youtube" | null;

export interface PlayerState {
  queue: Track[];
  original: Track[];
  index: number;
  context: string | null;
  isPlaying: boolean;
  buffering: boolean;
  positionMs: number;
  durationMs: number;
  source: PlaybackSource;
  error: string | null;
  shuffle: boolean;
  repeat: RepeatMode;
  autoplay: boolean;
  volume: number;
  muted: boolean;
  eqEnabled: boolean;
  eqGains: number[];
  eqCustom: EqCustomPreset[];
  fullscreen: boolean;
  panel: "queue" | "lyrics" | null;
}

const initial: PlayerState = {
  queue: [],
  original: [],
  index: -1,
  context: null,
  isPlaying: false,
  buffering: false,
  positionMs: 0,
  durationMs: 0,
  source: null,
  error: null,
  shuffle: false,
  repeat: "off",
  autoplay: true,
  volume: 0.8,
  muted: false,
  eqEnabled: true,
  eqGains: FLAT_EQ,
  eqCustom: [],
  fullscreen: false,
  panel: null,
};

let state = initial;
const listeners = new Set<() => void>();
const PREFS_KEY = "liner_web_player";

export function getPlayerState(): PlayerState {
  return state;
}

export function setPlayerState(patch: Partial<PlayerState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (
    "volume" in patch || "muted" in patch || "eqEnabled" in patch || "eqGains" in patch ||
    "eqCustom" in patch || "shuffle" in patch || "repeat" in patch || "autoplay" in patch
  ) savePrefs();
}

export function subscribePlayer(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function usePlayer<T>(select: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    subscribePlayer,
    () => select(state),
    () => select(initial),
  );
}

export function currentTrack(s: PlayerState = state): Track | null {
  return s.queue[s.index] ?? null;
}

function savePrefs() {
  try {
    const { volume, muted, eqEnabled, eqGains, eqCustom, shuffle, repeat, autoplay } = state;
    localStorage.setItem(PREFS_KEY, JSON.stringify({ volume, muted, eqEnabled, eqGains, eqCustom, shuffle, repeat, autoplay }));
  } catch {}
}

// Call from an effect: localStorage is browser-only.
export function loadPlayerPrefs(): void {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return;
    const p = JSON.parse(raw) as Record<string, unknown>;
    state = {
      ...state,
      volume: typeof p["volume"] === "number" ? Math.min(1, Math.max(0, p["volume"])) : state.volume,
      muted: p["muted"] === true,
      eqEnabled: p["eqEnabled"] !== false,
      eqGains: normalizeEqGains(p["eqGains"]),
      eqCustom: normalizeEqCustomPresets(p["eqCustom"]),
      shuffle: p["shuffle"] === true,
      repeat: p["repeat"] === "all" || p["repeat"] === "one" ? p["repeat"] : "off",
      autoplay: p["autoplay"] !== false,
    };
    listeners.forEach((l) => l());
  } catch {}
}
