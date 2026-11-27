// "Cambiar mixes" rotates a small counter so the mixes are rebuilt from a
// different seed and order. It is kept on the device, next to the player state.
import { useSyncExternalStore } from "react";

const KEY = "marea:mixes:rotation:v1";
const listeners = new Set<() => void>();
let rotation: number | null = null;

function read(): number {
  if (typeof window === "undefined") return 0;
  const stored = Number(window.localStorage.getItem(KEY));
  return Number.isFinite(stored) && stored > 0 ? stored : 0;
}

function snapshot(): number {
  if (rotation === null) rotation = read();
  return rotation;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function rotateMixes(): void {
  rotation = snapshot() + 1;
  try {
    window.localStorage.setItem(KEY, String(rotation));
  } catch {
    // Private mode: the mixes still change for this session.
  }
  for (const listener of listeners) listener();
}

export function useMixRotation(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}
