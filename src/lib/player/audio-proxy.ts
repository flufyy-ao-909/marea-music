// YouTube audio uses a same-origin relay so the equalizer (Web Audio) can
// process the stream and Range requests stay stable.
function isGooglevideo(url: URL): boolean {
  const host = url.hostname;
  return (
    (host === "googlevideo.com" || host.endsWith(".googlevideo.com")) &&
    url.searchParams.has("expire") &&
    (url.searchParams.has("sig") ||
      url.searchParams.has("signature") ||
      url.searchParams.has("lsig"))
  );
}

// Audius answers its stream endpoint with two cross-host redirects (API →
// creator node → storage). iOS Safari refuses that chain inside a media
// element, so those licensed streams can use the same-origin relay as well.
function isAudiusAudio(url: URL): boolean {
  return (
    url.hostname === "api.audius.co" && /^\/v1\/tracks\/[A-Za-z0-9]+\/stream\/?$/.test(url.pathname)
  );
}

// Jamendo streams are plain MP3 files from its storage subdomains.
function isJamendoAudio(url: URL): boolean {
  const host = url.hostname;
  return host === "jamendo.com" || host.endsWith(".jamendo.com");
}

export function isAllowedAudioUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username !== "" || url.password !== "") {
    return false;
  }
  return isGooglevideo(url) || isAudiusAudio(url) || isJamendoAudio(url);
}

export function audioProxyUrl(raw: string): string {
  // A stream the native wrapper already relayed must not be relayed twice.
  if (raw.startsWith("/api/audio?")) return raw;
  return `/api/audio?u=${encodeURIComponent(raw)}`;
}

// Signed googlevideo URLs reject large or open ranges; 256 KiB is accepted and
// still buffers several seconds of audio for a normal music bitrate.
const GOOGLEVIDEO_RANGE_CHUNK = 256 * 1024;

export function upstreamRange(range: string | null, bounded: boolean): string | undefined {
  if (!range) return undefined;
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) return undefined;
  const start = Number(match[1]);
  if (!Number.isSafeInteger(start)) return undefined;
  if (match[2]) {
    const end = Number(match[2]);
    if (!Number.isSafeInteger(end) || end < start) return undefined;
    return `bytes=${start}-${end}`;
  }
  return bounded ? `bytes=${start}-${start + GOOGLEVIDEO_RANGE_CHUNK - 1}` : range;
}
