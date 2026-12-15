// Marea audio resolver.
//
// YouTube bot-checks the address a stream is resolved from, so a Worker cannot
// resolve licensed music. This service runs on a machine with an ordinary home
// address: yt-dlp asks for the audio URL (with a PO token minted by the bgutil
// sidecar) and the bytes are proxied back from here, because both the token and
// the signed URL belong to this machine's IP.
//
//   GET /health
//   GET /stream?videoId=<id>&codec=aac|opus   (Range supported)
//
// Auth: RESOLVER_TOKEN, sent as `x-resolver-token` or `?token=`.
import { execFile } from "node:child_process";
import { createServer } from "node:http";

const PORT = Number(process.env["RESOLVER_PORT"] ?? process.env["PORT"] ?? 8080) || 8080;
const HOST = process.env["HOST"] ?? "127.0.0.1";
const TOKEN = process.env["RESOLVER_TOKEN"] ?? "";
const POT_URL = (process.env["POT_PROVIDER_URL"] ?? "").trim();
const PLAYER_CLIENT = (process.env["YTDLP_PLAYER_CLIENT"] ?? "").trim();
const YTDLP = process.env["YTDLP_BIN"] ?? "yt-dlp";
// For `python -m yt_dlp` installations (e.g. Windows without the standalone exe).
const YTDLP_PREFIX = (process.env["YTDLP_PREFIX"] ?? "").split(/\s+/).filter(Boolean);
const CACHE_MS = 60 * 60 * 1000;
const RESOLVE_TIMEOUT_MS = 25_000;

// A media element starts asking with `Range: bytes=0-`, which googlevideo
// answers with 403. Bounded chunks are accepted and still buffer several
// seconds of audio, so every upstream request is chunked here.
const RANGE_CHUNK = 256 * 1024;

// itag 140 is AAC in MP4 (iOS cannot decode the Opus/WebM ones in a media
// element), 251 is the high quality Opus stream.
const FORMATS = {
  aac: "140/139/bestaudio[ext=m4a]/bestaudio",
  opus: "251/250/249/bestaudio[ext=webm]/bestaudio",
};

const PASS_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
];

/** @type {Map<string, { url: string; at: number }>} */
const cache = new Map();

export function boundedRange(range) {
  if (!range) return undefined;
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) return undefined;
  const start = Number(match[1]);
  if (!Number.isSafeInteger(start)) return undefined;
  if (match[2]) {
    const end = Number(match[2]);
    return Number.isSafeInteger(end) && end >= start ? `bytes=${start}-${end}` : undefined;
  }
  return `bytes=${start}-${start + RANGE_CHUNK - 1}`;
}

function resolveUrl(videoId, codec) {
  const args = [
    ...YTDLP_PREFIX,
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "-f",
    FORMATS[codec],
  ];
  if (PLAYER_CLIENT) args.push("--extractor-args", `youtube:player_client=${PLAYER_CLIENT}`);
  if (POT_URL) args.push("--extractor-args", `youtubepot-bgutilhttp:base_url=${POT_URL}`);
  args.push("-g", `https://www.youtube.com/watch?v=${videoId}`);
  return new Promise((resolve, reject) => {
    execFile(YTDLP, args, { timeout: RESOLVE_TIMEOUT_MS, maxBuffer: 1 << 20 }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      const url = stdout
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.startsWith("https://"));
      if (url) resolve(url);
      else reject(new Error("yt-dlp returned no URL"));
    });
  });
}

async function streamUrl(videoId, codec) {
  const key = `${videoId}:${codec}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.url;
  const url = await resolveUrl(videoId, codec);
  cache.set(key, { url, at: Date.now() });
  return url;
}

function authorized(request, url) {
  if (!TOKEN) return true;
  return (
    request.headers["x-resolver-token"] === TOKEN || url.searchParams.get("token") === TOKEN
  );
}

function json(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

// Returns the upstream status. Error statuses are answered without writing, so
// the caller can resolve again and retry on the same response.
async function proxyAudio(response, target, range) {
  const upstream = await fetch(target, {
    headers: {
      ...(range ? { range } : {}),
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    },
  });
  if (upstream.status >= 400) {
    await upstream.body?.cancel().catch(() => undefined);
    return upstream.status;
  }
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-expose-headers": PASS_HEADERS.join(", "),
    "cache-control": "private, max-age=0, no-store",
  };
  for (const name of PASS_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  response.writeHead(upstream.status, headers);
  if (!upstream.body) {
    response.end();
    return upstream.status;
  }
  for await (const chunk of upstream.body) response.write(chunk);
  response.end();
  return upstream.status;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "range, x-resolver-token",
      "access-control-allow-methods": "GET, HEAD, OPTIONS",
      "access-control-max-age": "86400",
    });
    response.end();
    return;
  }

  if (url.pathname === "/health") {
    json(response, 200, { ok: true });
    return;
  }

  if (url.pathname !== "/stream") {
    json(response, 404, { error: "not_found" });
    return;
  }

  if (!authorized(request, url)) {
    json(response, 401, { error: "unauthorized" });
    return;
  }

  const videoId = url.searchParams.get("videoId") ?? "";
  const codec = url.searchParams.get("codec") === "opus" ? "opus" : "aac";
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    json(response, 400, { error: "invalid_video_id" });
    return;
  }

  const range = boundedRange(request.headers.range);
  try {
    let status = await proxyAudio(response, await streamUrl(videoId, codec), range);
    if (status === 403 || status === 410) {
      // A cached URL can expire or be rejected: resolve once more before failing.
      cache.delete(`${videoId}:${codec}`);
      status = await proxyAudio(response, await streamUrl(videoId, codec), range);
    }
    if (status >= 400) json(response, status, { error: "upstream" });
  } catch (error) {
    if (!response.headersSent) {
      json(response, 502, {
        error: "unresolved",
        message: error instanceof Error ? error.message.slice(0, 300) : String(error),
      });
    } else {
      response.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[resolver] listening on ${HOST}:${PORT} (pot provider ${POT_URL || "none"})`);
});
