import { useSyncExternalStore } from "react";
import type { Track } from "@/lib/music/model";

interface UiState {
  backdrop: string;
  addToPlaylist: Track | null;
  equalizerOpen: boolean;
  tasteOpen: boolean;
}

let state: UiState = {
  backdrop: "",
  addToPlaylist: null,
  equalizerOpen: false,
  tasteOpen: false,
};
const listeners = new Set<() => void>();

export function setUi(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useUi<T>(select: (s: UiState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => select(state),
    () => select({ backdrop: "", addToPlaylist: null, equalizerOpen: false, tasteOpen: false }),
  );
}
