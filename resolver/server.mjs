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

const PORT = Number(process.env["PORT"] ?? 8080);
const TOKEN = process.env["RESOLVER_TOKEN"] ?? "";
const POT_URL = process.env["POT_PROVIDER_URL"] ?? "http://bgutil:4416";
const YTDLP = process.env["YTDLP_BIN"] ?? "yt-dlp";
const CACHE_MS = 60 * 60 * 1000;
const RESOLVE_TIMEOUT_MS = 25_000;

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

function resolveUrl(videoId, codec) {
  const args = [
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "-f",
    FORMATS[codec],
    "--extractor-args",
    "youtube:player_client=mweb,tv,web_safari",
    "--extractor-args",
    `youtubepot-bgutilhttp:base_url=${POT_URL}`,
    "-g",
    `https://www.youtube.com/watch?v=${videoId}`,
  ];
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
  const header = request.headers["x-resolver-token"];
  const query = url.searchParams.get("token");
  return header === TOKEN || query === TOKEN;
}

function json(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function proxyAudio(request, response, target, range) {
  const upstream = await fetch(target, {
    headers: {
      ...(range ? { range } : {}),
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    },
  });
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

  const range = request.headers.range;
  try {
    let status = await proxyAudio(request, response, await streamUrl(videoId, codec), range);
    if (status === 403 || status === 410) {
      // A cached URL can expire or be rejected: resolve once more before failing.
      cache.delete(`${videoId}:${codec}`);
      if (!response.headersSent) {
        status = await proxyAudio(request, response, await streamUrl(videoId, codec), range);
      }
    }
    if (status >= 400 && !response.headersSent) json(response, status, { error: "upstream" });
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

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[resolver] listening on :${PORT} (pot provider ${POT_URL})`);
});
