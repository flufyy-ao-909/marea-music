// Central queue for app popups. Only one popup is visible at a time; the rest
// wait in priority order and are promoted when the active one closes.
const priorities = new Map<string, number>();

interface State {
  current: string | null;
  pending: string[];
}

let state: State = { current: null, pending: [] };
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

function promote() {
  if (state.current !== null) return;
  // Pick the highest-priority pending popup.
  let bestIndex = -1;
  let bestPriority = -Infinity;
  for (let i = 0; i < state.pending.length; i++) {
    const id = state.pending[i]!;
    const p = priorities.get(id) ?? 0;
    if (p > bestPriority) {
      bestPriority = p;
      bestIndex = i;
    }
  }
  if (bestIndex >= 0) {
    const id = state.pending.splice(bestIndex, 1)[0];
    if (!id) return;
    state.current = id;
  }
}

export function registerPopup(id: string, priority: number) {
  priorities.set(id, priority);
}

export function requestPopup(id: string) {
  if (state.current === id) return;
  if (state.pending.includes(id)) return;
  state.pending.push(id);
  promote();
  notify();
}

export function releasePopup(id: string) {
  if (state.current === id) {
    state.current = null;
  }
  state.pending = state.pending.filter((x) => x !== id);
  promote();
  notify();
}

export function currentPopup(): string | null {
  return state.current;
}

export function subscribePopups(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}