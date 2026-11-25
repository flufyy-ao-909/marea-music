// Presigned Liner audio lives on Cloudflare R2 without CORS headers. The desktop app
// injects CORS for that host; the browser needs a same-origin relay so the equalizer
// (Web Audio) can process the stream. Only presigned R2 URLs are relayed.
export function isAllowedAudioUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    url.hostname.endsWith(".r2.cloudflarestorage.com") &&
    url.searchParams.has("X-Amz-Signature")
  );
}

export function audioProxyUrl(raw: string): string {
  return `/api/audio?u=${encodeURIComponent(raw)}`;
}
