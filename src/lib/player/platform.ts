// Mobile browsers are much more reliable when the audio element owns the output
// directly. Routing it through a Web Audio graph can suspend playback when the
// screen locks, especially on iOS, so the graph is skipped there by default.
export function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isMobilePlaybackDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent || "";
  const data = (navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  }).userAgentData;
  return (
    Boolean(data?.mobile) ||
    isIOSDevice() ||
    /Android|Mobile|Tablet/i.test(userAgent)
  );
}
