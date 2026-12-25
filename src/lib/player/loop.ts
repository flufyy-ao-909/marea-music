// Mobile playback loops the media element so iOS keeps the audio session
// alive. The real end of a track is a jump from past the start back to the
// beginning; manual seeks must not be mistaken for it.
export function isLoopWrap(from: number, to: number, duration: number, manual = false): boolean {
  if (manual) return false;
  if (!Number.isFinite(duration) || duration <= 2) return false;
  // Any backward jump after the track has started is the loop wrapping. The
  // event can arrive a little late on a locked phone, so `to` may already be
  // past the first second; manual seeks are excluded by the caller's flag.
  return from > 3 && from - to > 2;
}
