import { createFileRoute } from "@tanstack/react-router";
import { isAllowedAudioUrl, upstreamRange } from "@/lib/player/audio-proxy";
import { audioInfo, readAudioRange, STORED_AUDIO_TYPE } from "@/lib/catalog/audio-store";
import { repairStoredAudio } from "@/lib/catalog/cloud-ingest";

const PASS_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
];
const YOUTUBE_CLIENTS: Record<string, { userAgent: string; origin: string }> = {
  // Streams resolved by a real browser are signed for the web client, and
  // googlevideo turns a mismatched client into a 403.
  WEB: {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    origin: "https://www.youtube.com",
  },
  VISIONOS: {
    userAgent:
      "com.google.visionos.youtube/1.04(RealityDevice17,1; U; CPU visionOS 26_6_0 like Mac OS X; en_US)",
    origin: "https://music.youtube.com",
  },
  ANDROID_VR: {
    userAgent:
      "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    origin: "https://www.youtube.com",
  },
  ANDROID: {
    userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    origin: "https://www.youtube.com",
  },
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const WAIT_MAX_MS = 45_000;
const WAIT_STEP_MS = 500;
const STALE_MS = 35_000;

function isGoogleVideo(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "googlevideo.com" || host.endsWith(".googlevideo.com");
  } catch {
    return false;
  }
}

function youtubeHeaders(url: string): Record<string, string> {
  let client = "ANDROID";
  try {
    client = new URL(url).searchParams.get("c") ?? client;
  } catch {
    // Keep the Android headers; the URL was already validated above.
  }
  const profile = YOUTUBE_CLIENTS[client] ?? YOUTUBE_CLIENTS["ANDROID"]!;
  return {
    "user-agent": profile.userAgent,
    referer: `${profile.origin}/`,
    origin: profile.origin,
    accept: "*/*",
  };
}

function parseRange(
  header: string | null,
  total: number,
): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const rawStart = match[1] ?? "";
  const rawEnd = match[2] ?? "";
  if (!rawStart && !rawEnd) return "invalid";
  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return "invalid";
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : total - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) {
      return "invalid";
    }
    end = Math.min(end, total - 1);
  }
  if (start >= total || total <= 0) return "invalid";
  return { start, end };
}

// Stored audio: the bytes live in R2/KV, so a media element gets plain byte
// ranges with no upstream dependency and no expiry. `wait=1` covers the short
// propagation delay of a fresh ingest right after it was uploaded.
async function serveStored(id: string, request: Request): Promise<Response> {
  if (!VIDEO_ID.test(id)) return new Response("Not allowed", { status: 400 });
  const wait = new URL(request.url).searchParams.get("wait") === "1";
  const deadline = Date.now() + (wait ? WAIT_MAX_MS : 0);
  let info = await audioInfo(id).catch(() => null);
  while (!info && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
    info = await audioInfo(id).catch(() => null);
  }
  if (!info)
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

  const total = info.total;
  const rangeHeader = request.headers.get("range");
  let start = 0;
  let end = total - 1;
  const parsed = parseRange(rangeHeader, total);
  if (parsed === "invalid") {
    return new Response("Range not satisfiable", {
      status: 416,
      headers: { "content-range": `bytes */${total}` },
    });
  }
  if (parsed) {
    start = parsed.start;
    end = parsed.end;
  }

  const chunked = info.chunked;
  // Wait until the requested bytes have been downloaded, but only while the
  // download is still making progress. A partial download that stopped (stale
  // meta) is restarted instead of failing the request, so a phone that cached
  // the stream URL of a failed download recovers on its own the next time.
  let attemptDeadline = Date.now() + (wait ? WAIT_MAX_MS : 0);
  let served: { bytes: ArrayBuffer; end: number } | null = null;
  let currentInfo = info;
  let repairing = false;
  for (;;) {
    served = await readAudioRange(id, start, end, chunked).catch(() => null);
    if (served && served.bytes.byteLength > 0) break;
    if (currentInfo.complete) break;
    if (Date.now() - currentInfo.updated > STALE_MS) {
      if (!repairing) {
        repairing = true;
        void repairStoredAudio(id).catch(() => false);
        if (wait) attemptDeadline = Date.now() + WAIT_MAX_MS;
      }
      if (!wait) break;
    }
    if (Date.now() >= attemptDeadline) break;
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
    const next = await audioInfo(id).catch(() => null);
    if (next) currentInfo = next;
  }
  if (!served || served.bytes.byteLength === 0) {
    return new Response("Not ready", {
      status: 503,
      headers: { "retry-after": "2", "cache-control": "no-store" },
    });
  }
  const last = served.end;
  const body = served.bytes;
  const headers = new Headers({
    "content-type": STORED_AUDIO_TYPE,
    "accept-ranges": "bytes",
    "content-length": String(body.byteLength),
    "content-range": `bytes ${start}-${last}/${total}`,
    "cache-control": currentInfo.complete ? "public, max-age=86400, immutable" : "no-store",
  });
  if (!rangeHeader && currentInfo.complete) {
    const fullHeaders = new Headers({
      "content-type": STORED_AUDIO_TYPE,
      "accept-ranges": "bytes",
      "content-length": String(body.byteLength),
      "cache-control": "public, max-age=86400, immutable",
    });
    return new Response(body, { status: 200, headers: fullHeaders });
  }
  return new Response(body, { status: 206, headers });
}

export const Route = createFileRoute("/api/audio")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const id = params.get("id");
        if (id && !params.get("u")) return serveStored(id, request);
        const target = params.get("u") ?? "";
        if (target.length > 8192 || !isAllowedAudioUrl(target)) {
          return new Response("Not allowed", { status: 400 });
        }
        const range = request.headers.get("range");
        const youtube = isGoogleVideo(target);
        const upstreamRangeHeader = upstreamRange(range, youtube);
        const headers: Record<string, string> = {
          ...(upstreamRangeHeader ? { range: upstreamRangeHeader } : {}),
          ...(youtube ? youtubeHeaders(target) : {}),
        };
        let upstream: Response;
        try {
          upstream = await fetch(target, {
            headers,
            // googlevideo answers with a redirect when the request comes from a
            // different address than the one that resolved the URL (the edge
            // and the player do not always share one). Refusing redirects turned
            // that into a 502 and left the element with no audio at all.
            redirect: "follow",
          });
        } catch {
          return new Response("Upstream unreachable", { status: 502 });
        }
        const responseHeaders = new Headers({
          "Cache-Control": youtube ? "private, max-age=0, no-store" : "private, max-age=3600",
        });
        for (const name of PASS_HEADERS) {
          const value = upstream.headers.get(name);
          if (value) responseHeaders.set(name, value);
        }
        return new Response(upstream.body, {
          status: upstream.status,
          headers: responseHeaders,
        });
      },
    },
  },
});
