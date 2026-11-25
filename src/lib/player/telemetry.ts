// Reports listens to Liner (POST /v1/me/playback/events) with the same rules as the
// desktop PlaybackTelemetryTracker: Daily Mixes and history are built from these.
import { liner } from "@/lib/liner/endpoints";
import { toSnapshot, type Track } from "@/lib/liner/model";
import type { PlaybackContext } from "@/lib/liner/contracts";

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

function parseContext(raw: string | null): PlaybackContext | undefined {
  if (!raw) return undefined;
  const [type, ...rest] = raw.split(":");
  return { type: type || "direct", ...(rest.length ? { id: rest.join(":") } : {}) };
}

export function shouldReport(playedMs: number, completed: boolean): boolean {
  return playedMs >= 3000 || completed;
}

export function isSkip(playedMs: number, completed: boolean): boolean {
  return !completed && playedMs < 30_000;
}

export class PlayTracker {
  private track: Track | null = null;
  private context: PlaybackContext | undefined;
  private playbackId = "";
  private listeningId = "";
  private lastActivity = 0;
  private played = 0;
  private lastTick: number | null = null;
  private done = false;
  private loops = 0;
  private seekedBack = false;

  private listening(): string {
    const now = Date.now();
    if (!this.listeningId || now - this.lastActivity > SESSION_TIMEOUT_MS) this.listeningId = crypto.randomUUID();
    this.lastActivity = now;
    return this.listeningId;
  }

  start(track: Track, context: string | null) {
    this.flush();
    this.track = track;
    this.context = parseContext(context);
    this.playbackId = crypto.randomUUID();
    this.played = 0;
    this.lastTick = null;
    this.done = false;
    this.loops = 0;
    this.seekedBack = false;
    this.listening();
  }

  playing() { this.lastTick = Date.now(); this.lastActivity = this.lastTick; }

  paused() {
    const now = Date.now();
    if (this.lastTick !== null) {
      const d = now - this.lastTick;
      if (d > 0 && d < 10_000) this.played += d;
    }
    this.lastTick = null;
    this.lastActivity = now;
  }

  tick(isPlaying: boolean) {
    if (!this.track) return;
    const now = Date.now();
    if (isPlaying && this.lastTick !== null) {
      const d = now - this.lastTick;
      if (d > 0 && d < 5000) this.played += d;
    }
    this.lastTick = isPlaying ? now : null;
    this.lastActivity = now;
  }

  seekBack() { this.seekedBack = true; }

  completed(repeatOne: boolean) {
    this.paused();
    this.done = true;
    if (repeatOne) this.loops += 1;
  }

  flush() {
    const track = this.track;
    if (!track) return;
    this.paused();
    const duration = track.durationMs > 0 ? track.durationMs : this.played;
    const rate = Math.min(1, Math.max(0, duration > 0 ? this.played / duration : this.done ? 1 : 0));
    if (shouldReport(this.played, this.done)) {
      void liner
        .recordPlayback({
          playbackSessionId: this.playbackId,
          listeningSessionId: this.listening(),
          trackId: track.id,
          trackSnapshot: toSnapshot(track),
          playedDurationMs: Math.round(this.played),
          ...(track.durationMs > 0 ? { trackDurationMs: track.durationMs } : {}),
          completionRate: Number(rate.toFixed(4)),
          completed: this.done,
          skipped: isSkip(this.played, this.done),
          loopCount: this.loops,
          hasSeekBackward: this.seekedBack,
          ...(this.context ? { context: this.context } : {}),
        })
        .catch(() => undefined);
    }
    this.track = null;
  }
}
