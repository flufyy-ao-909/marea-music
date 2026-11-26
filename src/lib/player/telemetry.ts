// Local listening telemetry for Marea. It feeds the per-account history and the
// weekly mix without sending playback data to an external account.
import { recordHistory } from "@/lib/library/actions";
import type { Track } from "@/lib/liner/model";

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

export function shouldReport(playedMs: number, completed: boolean): boolean {
  return playedMs >= 3000 || completed;
}

export function isSkip(playedMs: number, completed: boolean): boolean {
  return !completed && playedMs < 30_000;
}

export class PlayTracker {
  private track: Track | null = null;
  private context: string | null = null;
  private listeningId = "";
  private lastActivity = 0;
  private played = 0;
  private lastTick: number | null = null;
  private done = false;

  private listening(): string {
    const now = Date.now();
    if (!this.listeningId || now - this.lastActivity > SESSION_TIMEOUT_MS) {
      this.listeningId = crypto.randomUUID();
    }
    this.lastActivity = now;
    return this.listeningId;
  }

  start(track: Track, context: string | null) {
    this.flush();
    this.track = track;
    this.context = context;
    this.played = 0;
    this.lastTick = null;
    this.done = false;
    this.listening();
  }

  playing() {
    this.lastTick = Date.now();
    this.lastActivity = this.lastTick;
  }

  paused() {
    const now = Date.now();
    if (this.lastTick !== null) {
      const delta = now - this.lastTick;
      if (delta > 0 && delta < 10_000) this.played += delta;
    }
    this.lastTick = null;
    this.lastActivity = now;
  }

  tick(isPlaying: boolean) {
    if (!this.track) return;
    const now = Date.now();
    if (isPlaying && this.lastTick !== null) {
      const delta = now - this.lastTick;
      if (delta > 0 && delta < 5000) this.played += delta;
    }
    this.lastTick = isPlaying ? now : null;
    this.lastActivity = now;
  }

  seekBack() {
    // Kept for API compatibility with the player; local history does not need it.
  }

  completed(_repeatOne: boolean) {
    this.paused();
    this.done = true;
  }

  flush() {
    const track = this.track;
    if (!track) return;
    this.paused();
    if (shouldReport(this.played, this.done)) {
      recordHistory(track, this.context ?? undefined);
    }
    this.track = null;
    this.context = null;
  }
}
