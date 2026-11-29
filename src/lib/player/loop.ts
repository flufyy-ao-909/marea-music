// Mobile playback loops the media element so iOS keeps the audio session
// alive. The real end of a track is a jump from past the start back to the
// beginning; manual seeks must not be mistaken for it.
export function isLoopWrap(from: number, to: number, duration: number, manual = false): boolean {
  if (manual) return false;
  if (!Number.isFinite(duration) || duration <= 2) return false;
  return from > 3 && to < 1.5 && from - to > 2;
}
