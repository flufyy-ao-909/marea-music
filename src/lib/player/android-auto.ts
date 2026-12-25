// Android Auto: inside the Capacitor wrapper a native Media3 service plays the
// queue for the car. This module mirrors the queue to that service and, while
// the car is playing, turns the app into a remote for it: the native player
// keeps the audio session and the app shows what is playing and sends controls.
import { getPlayerState, subscribePlayer } from "./store";

export interface AndroidAutoState {
  playing: boolean;
  buffering: boolean;
  ended: boolean;
  index: number;
  positionMs: number;
  durationMs: number;
  trackId: string;
}

interface NativeAutoState {
  active?: boolean;
  released?: boolean;
  playing?: boolean;
  buffering?: boolean;
  ended?: boolean;
  index?: number;
  positionMs?: number;
  durationMs?: number;
  trackId?: string;
}

interface AndroidAutoPlugin {
  syncQueue(options: {
    tracks: string;
    index: number;
    playing: boolean;
    positionMs: number;
  }): Promise<void>;
  control(options: { action: string; positionMs?: number }): Promise<void>;
  getState(): Promise<NativeAutoState>;
  addListener?(
    event: string,
    listener: (data: NativeAutoState) => void,
  ): Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, unknown>;
  addListener?: (plugin: string, event: string, listener: (data: unknown) => void) => unknown;
}

const MAX_TRACKS = 300;
const POSITION_SYNC_MS = 2_000;
const RELEASE_GUARD_MS = 1_500;

let plugin: AndroidAutoPlugin | null = null;
let initialized = false;
let remoteActive = false;
let suppressUntil = 0;
let stateHandler: ((state: AndroidAutoState) => void) | null = null;
let lastRemote: AndroidAutoState | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastFullKey = "";
let lastSentAt = 0;

function autoPlugin(): AndroidAutoPlugin | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  if (!bridge?.isNativePlatform?.()) return null;
  const native = bridge.Plugins?.["MareaAuto"] as AndroidAutoPlugin | undefined;
  return typeof native?.syncQueue === "function" ? native : null;
}

// True while the native car player owns playback.
export function isAndroidAutoActive(): boolean {
  return remoteActive;
}

// Sends a transport control to the native player. Returns false when the car
// player is not in charge, so the caller keeps its normal web playback path.
export function androidAutoControl(
  action: "play" | "pause" | "next" | "previous" | "seek" | "stop",
  positionMs?: number,
): boolean {
  if (!plugin || !remoteActive) return false;
  if (action === "stop") {
    remoteActive = false;
    lastRemote = null;
    suppressUntil = Date.now() + RELEASE_GUARD_MS;
  }
  void plugin
    .control({ action, ...(positionMs !== undefined ? { positionMs } : {}) })
    .catch(() => undefined);
  return true;
}

// The user picked music in the app: stop the car player so the two never play
// at the same time.
export function releaseAndroidAuto(): void {
  if (!plugin || !remoteActive) return;
  remoteActive = false;
  lastRemote = null;
  suppressUntil = Date.now() + RELEASE_GUARD_MS;
  void plugin.control({ action: "stop" }).catch(() => undefined);
}

function toState(data: NativeAutoState): AndroidAutoState {
  return {
    playing: data.playing === true,
    buffering: data.buffering === true,
    ended: data.ended === true,
    index: typeof data.index === "number" ? data.index : -1,
    positionMs: typeof data.positionMs === "number" ? Math.max(0, data.positionMs) : 0,
    durationMs: typeof data.durationMs === "number" ? Math.max(0, data.durationMs) : 0,
    trackId: typeof data.trackId === "string" ? data.trackId : "",
  };
}

function applyNative(data: NativeAutoState | null | undefined): void {
  if (!data) return;
  if (Date.now() < suppressUntil) return;
  if (data.released) {
    if (!remoteActive) return;
    remoteActive = false;
    const previous = lastRemote;
    lastRemote = null;
    if (previous) stateHandler?.({ ...previous, playing: false, buffering: false });
    return;
  }
  if (data.active === false) {
    const wasActive = remoteActive;
    remoteActive = false;
    lastRemote = null;
    if (wasActive && stateHandler) {
      const s = getPlayerState();
      stateHandler({
        playing: false,
        buffering: false,
        ended: false,
        index: s.index,
        positionMs: s.positionMs,
        durationMs: s.durationMs,
        trackId: "",
      });
    }
    return;
  }
  const state = toState(data);
  if (state.index < 0) return;
  if (state.ended) {
    remoteActive = false;
    lastRemote = null;
    stateHandler?.({ ...state, playing: false, buffering: false, ended: false });
    return;
  }
  remoteActive = true;
  lastRemote = state;
  stateHandler?.(state);
}

function fullKey(): string {
  const s = getPlayerState();
  const ids = s.queue.map((track) => track.id).join("\n");
  return `${ids}|${s.index}|${s.isPlaying ? 1 : 0}`;
}

function pushQueue(): void {
  if (!plugin || remoteActive) return;
  const s = getPlayerState();
  const tracks = s.queue.slice(0, MAX_TRACKS).map((track) => ({
    id: track.id,
    title: track.title,
    artists: track.artists,
    coverUrl: track.coverUrl || "",
    durationMs: track.durationMs || 0,
    audioUrl: track.audioUrl || "",
  }));
  lastFullKey = fullKey();
  lastSentAt = Date.now();
  void plugin
    .syncQueue({
      tracks: JSON.stringify(tracks),
      index: s.index,
      playing: s.isPlaying,
      positionMs: Math.max(0, Math.round(s.positionMs)),
    })
    .catch(() => undefined);
}

function scheduleQueueSync(): void {
  if (!plugin || remoteActive) return;
  const key = fullKey();
  if (key === lastFullKey && Date.now() - lastSentAt < POSITION_SYNC_MS) return;
  if (syncTimer) clearTimeout(syncTimer);
  const delay = key === lastFullKey ? 0 : 250;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    pushQueue();
  }, delay);
}

// Wires the bridge once the player exists. Without the wrapper this is a no-op.
export function initAndroidAuto(onState: (state: AndroidAutoState) => void): void {
  stateHandler = onState;
  if (initialized) return;
  const native = autoPlugin();
  if (!native) return;
  plugin = native;
  initialized = true;
  const listener = (data: unknown) => applyNative((data ?? null) as NativeAutoState | null);
  try {
    if (typeof native.addListener === "function") {
      void Promise.resolve(native.addListener("state", listener)).catch(() => undefined);
    } else {
      const bridge = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
      bridge?.addListener?.("MareaAuto", "state", listener);
    }
  } catch {
    // Old wrappers may lack the event bridge; queue mirroring still works.
  }
  void Promise.resolve(native.getState())
    .then((state) => applyNative(state))
    .catch(() => undefined);
  subscribePlayer(scheduleQueueSync);
  scheduleQueueSync();
}
