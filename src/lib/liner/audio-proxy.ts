// Presigned Liner audio lives on Cloudflare R2 without CORS headers. The desktop app
// injects CORS for that host; the browser needs a same-origin relay so the equalizer
// (Web Audio) can process the stream. Direct YouTube audio uses the same relay so it
// gets a stable same-origin URL and Range requests.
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

export function isAllowedAudioUrl(raw: string): boolean {
  // Signed URLs are validated below; this guard keeps the parser behavior explicit.
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (
    url.protocol !== "https:" ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    return false;
  }
  const presignedR2 =
    url.hostname.endsWith(".r2.cloudflarestorage.com") &&
    url.searchParams.has("X-Amz-Signature");
  return presignedR2 || isGooglevideo(url);
}

export function audioProxyUrl(raw: string): string {
  return `/api/audio?u=${encodeURIComponent(raw)}`;
}

// Signed googlevideo URLs reject large or open ranges; 256 KiB is accepted and
// still buffers several seconds of audio for a normal music bitrate.
const GOOGLEVIDEO_RANGE_CHUNK = 256 * 1024;

// googlevideo rejects open-ended ranges on signed adaptive URLs. Browsers open
// media requests with `bytes=0-`, so turn that into a bounded first chunk. R2
// presigned URLs accept the open range and keep it as-is.
export function upstreamRange(
  range: string | null,
  bounded: boolean,
): string | undefined {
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
