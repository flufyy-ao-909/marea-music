import { useRef, useSyncExternalStore } from "react";
import {
  FLAT_EQ,
  normalizeEqCustomPresets,
  normalizeEqGains,
  type EqCustomPreset,
} from "./equalizer";
import type { Track } from "@/lib/music/model";

export type RepeatMode = "off" | "all" | "one";
export type PlaybackSource = "stream" | "youtube" | null;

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
  eqMobile: boolean;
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
  eqMobile: false,
  eqGains: FLAT_EQ,
  eqCustom: [],
  fullscreen: false,
  panel: null,
};

let state = initial;
const listeners = new Set<() => void>();
const PREFS_KEY = "marea_web_player";

export function getPlayerState(): PlayerState {
  return state;
}

export function setPlayerState(patch: Partial<PlayerState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (
    "volume" in patch ||
    "muted" in patch ||
    "eqEnabled" in patch ||
    "eqMobile" in patch ||
    "eqGains" in patch ||
    "eqCustom" in patch ||
    "shuffle" in patch ||
    "repeat" in patch ||
    "autoplay" in patch
  )
    savePrefs();
}

export function subscribePlayer(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// Selectors like `(s) => ({ queue: s.queue, index: s.index })` build a new object on
// every read. useSyncExternalStore compares snapshots with Object.is, so without a
// cache React sees a change on every render and loops until error #185.
function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((value, i) => Object.is(value, b[i]));
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

export function usePlayer<T>(select: (s: PlayerState) => T): T {
  const cache = useRef<{ value: T } | null>(null);
  const getSnapshot = () => {
    const next = select(state);
    if (cache.current && shallowEqual(cache.current.value, next)) return cache.current.value;
    cache.current = { value: next };
    return next;
  };
  return useSyncExternalStore(subscribePlayer, getSnapshot, getSnapshot);
}

export function currentTrack(s: PlayerState = state): Track | null {
  return s.queue[s.index] ?? null;
}

function savePrefs() {
  try {
    const { volume, muted, eqEnabled, eqMobile, eqGains, eqCustom, shuffle, repeat, autoplay } =
      state;
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        volume,
        muted,
        eqEnabled,
        eqMobile,
        eqGains,
        eqCustom,
        shuffle,
        repeat,
        autoplay,
      }),
    );
  } catch {
    // Storage can be unavailable in private or embedded browsers.
  }
}

// Call from an effect: localStorage is browser-only.
export function loadPlayerPrefs(): void {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return;
    const p = JSON.parse(raw) as Record<string, unknown>;
    state = {
      ...state,
      volume:
        typeof p["volume"] === "number" ? Math.min(1, Math.max(0, p["volume"])) : state.volume,
      muted: p["muted"] === true,
      eqEnabled: p["eqEnabled"] !== false,
      eqMobile: p["eqMobile"] === true,
      eqGains: normalizeEqGains(p["eqGains"]),
      eqCustom: normalizeEqCustomPresets(p["eqCustom"]),
      shuffle: p["shuffle"] === true,
      repeat: p["repeat"] === "all" || p["repeat"] === "one" ? p["repeat"] : "off",
      autoplay: p["autoplay"] !== false,
    };
    listeners.forEach((l) => l());
  } catch {
    // Ignore malformed or unavailable stored preferences.
  }
}
