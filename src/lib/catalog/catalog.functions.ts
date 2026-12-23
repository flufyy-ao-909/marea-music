import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl, setResponseHeader } from "@tanstack/react-start/server";
import { catalogSchema } from "./catalog-schema";
import { innertubeCatalog } from "./innertube/innertubeCatalog";
import { browserBinding, browserDownload } from "./browser-stream";
import { audioStorageAvailable, hasStoredAudio, writeStoredAudio } from "./audio-store";
import { InnertubeError } from "./innertube/innertubeClient";
import {
  resolveDirectAudioStream,
  toVideoId,
  YouTubeAudioError,
  type ResolvedAudioStream,
} from "./innertube/innertubeAudio";
import { MusicLinkError, resolveMusicLink } from "./links";
import { discoveryTracks } from "./discovery";

// A resolver on a home connection (see resolver/) is the only way to reach
// licensed music: YouTube bot-checks the Worker's address. Its token and signed
// URLs belong to that machine, so the client plays its URL straight instead of
// asking the Worker for one.
function resolverStream(id: string, codec?: "opus" | "aac"): ResolvedAudioStream | null {
  const base = (process.env["MAREA_RESOLVER_URL"] ?? "").trim().replace(/\/+$/, "");
  const videoId = toVideoId(id);
  if (!base || !videoId) return null;
  const params = new URLSearchParams({ videoId, codec: codec ?? "opus" });
  const token = (process.env["MAREA_RESOLVER_TOKEN"] ?? "").trim();
  if (token) params.set("token", token);
  const aac = codec === "aac";
  return {
    url: `${base}/stream?${params.toString()}`,
    mimeType: aac ? "audio/mp4" : "audio/webm",
    codec: aac ? "aac" : "opus",
    bitrate: 128_000,
    itag: aac ? 140 : 251,
    expiresAt: null,
  };
}

// Audio the browser downloaded lives in storage (R2, or Workers KV meanwhile)
// and plays from Marea itself: no signed URL, no expiry, same-origin for every
// phone. `wait=1` tells the route that a fresh ingest may still be propagating.
function storedStream(videoId: string, bytes?: number, wait = false): ResolvedAudioStream {
  return {
    url: `/api/audio?id=${encodeURIComponent(videoId)}${wait ? "&wait=1" : ""}`,
    mimeType: "audio/mp4",
    codec: "aac",
    bitrate: 128_000,
    itag: 140,
    expiresAt: null,
    ...(bytes ? { contentLength: bytes } : {}),
  };
}

// The home fetcher (resolver/poller.mjs) connects outward to the broker Worker,
// so the Worker never needs an inbound tunnel to the home connection. When the
// song is not stored, it is enqueued here and the Worker waits for the upload.
interface BrokerStub {
  fetch(input: string, init?: RequestInit): Promise<Response>;
}

async function brokerBinding(): Promise<BrokerStub | null> {
  try {
    const specifier = "cloudflare:workers";
    const mod = (await import(/* @vite-ignore */ specifier)) as {
      env?: Record<string, unknown>;
    };
    return (mod.env?.["RESOLVER_BROKER"] as BrokerStub | undefined) ?? null;
  } catch {
    return null;
  }
}

async function brokerStream(id: string): Promise<ResolvedAudioStream | null> {
  const base = (process.env["MAREA_BROKER_URL"] ?? "").trim().replace(/\/+$/, "");
  const token = (process.env["MAREA_BROKER_TOKEN"] ?? "").trim();
  const videoId = toVideoId(id);
  const stub = await brokerBinding();
  if ((!base && !stub) || !videoId) return null;
  if (!(await audioStorageAvailable().catch(() => false))) return null;
  const started = Date.now();
  const target = stub ? "https://broker/enqueue" : `${base}/enqueue`;
  try {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-resolver-token": token } : {}),
      },
      body: JSON.stringify({ id: videoId }),
      signal: AbortSignal.timeout(34_000),
    };
    const response = stub ? await stub.fetch(target, init) : await fetch(target, init);
    if (!response.ok) {
      console.error("[marea] broker status", response.status, stub ? "binding" : "url");
      return null;
    }
    const result = (await response.json()) as { done?: boolean; offline?: boolean };
    console.log(
      "[marea] broker",
      videoId,
      result.offline ? "offline" : result.done ? "stored" : "no-audio",
      `${Date.now() - started}ms`,
    );
    return result.done ? storedStream(videoId, undefined, true) : null;
  } catch (error) {
    console.error("[marea] broker enqueue", error instanceof Error ? error.message : String(error));
    return null;
  }
}

// A stored song is served without touching YouTube or the home resolver.
async function storedStreamFor(id: string): Promise<ResolvedAudioStream | null> {
  const videoId = toVideoId(id);
  if (!videoId) return null;
  try {
    const stored = await hasStoredAudio(videoId);
    return stored !== null ? storedStream(videoId, stored || undefined) : null;
  } catch {
    return null;
  }
}

function ingestConfig(videoId: string): { uploadUrl: string; token: string } | null {
  const token = (process.env["MAREA_INGEST_TOKEN"] ?? "").trim();
  if (!token) return null;
  let origin = (process.env["MAREA_PUBLIC_URL"] ?? "").trim();
  if (!origin) {
    try {
      origin = new URL(getRequestUrl()).origin;
    } catch {
      origin = "";
    }
  }
  if (!origin) return null;
  return {
    uploadUrl: `${origin.replace(/\/+$/, "")}/api/ingest?id=${encodeURIComponent(videoId)}`,
    token,
  };
}

// Browser Run allows one new browser every 20 seconds on the free plan, so
// launches are spaced here and a failure pauses them: a burst of songs must not
// turn into a burst of rejected browser calls.
const BROWSER_SPACING_MS = 21_000;
let lastBrowserLaunch = 0;
let browserPausedUntil = 0;
let browserChain: Promise<void> = Promise.resolve();

function browserTurn(): Promise<void> {
  const next = browserChain.then(async () => {
    const wait = lastBrowserLaunch + BROWSER_SPACING_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastBrowserLaunch = Date.now();
  });
  browserChain = next.catch(() => undefined);
  return next;
}

// A Cloudflare browser is the only thing that gets past the bot check on a
// network where YouTube rejects the Worker's own requests. It downloads the
// AAC audio and posts the bytes to the ingest endpoint; the phone then streams
// them from /api/audio.
async function storedIfAny(videoId: string): Promise<ResolvedAudioStream | null> {
  try {
    const stored = await hasStoredAudio(videoId);
    return stored !== null ? storedStream(videoId, stored || undefined) : null;
  } catch (error) {
    console.error("[marea] audio store head", error instanceof Error ? error.message : error);
    return null;
  }
}

async function ingestedStream(id: string): Promise<ResolvedAudioStream | null> {
  const videoId = toVideoId(id);
  if (!videoId) return null;
  const already = await storedIfAny(videoId);
  if (already) return already;
  const upload = ingestConfig(videoId);
  if (!upload) return null;
  const binding = await browserBinding();
  if (!binding || !(await audioStorageAvailable())) return null;
  // YouTube bot-checks the browser address now and then, and a rejected chunk
  // comes from a changed address: a fresh browser gets a new address, so the
  // song gets more than one try before giving up.
  const ATTEMPTS = 3;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (Date.now() < browserPausedUntil) return null;
    await browserTurn();
    // Another request may have finished the same song while this one waited
    // its turn for the browser: use the stored copy instead of launching again.
    const ready = await storedIfAny(videoId);
    if (ready) return ready;
    const started = Date.now();
    try {
      const result = await browserDownload(binding, videoId, upload, AbortSignal.timeout(70_000));
      console.log(
        "[marea] cloud resolver",
        videoId,
        result.bytes,
        `${Date.now() - started}ms`,
        `try ${attempt + 1}`,
      );
      return storedStream(videoId, result.bytes, true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[marea] cloud resolver failed ${videoId} try ${attempt + 1}:`, message);
      if (/429|rate limit/i.test(message)) {
        browserPausedUntil = Date.now() + 60_000;
        return null;
      }
    }
  }
  browserPausedUntil = Date.now() + 10_000;
  return null;
}

// Bounded ranges are what googlevideo accepts from the Worker (the same shape
// the relay uses), so the audio can be fetched in full and stored once instead
// of being relayed on every listen.
const DOWNLOAD_CHUNK = 256 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const CLIENT_HEADERS: Record<string, { userAgent: string; origin: string }> = {
  ANDROID: {
    userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    origin: "https://www.youtube.com",
  },
  IOS: {
    userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)",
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
};

function googlevideoHeaders(url: string): Record<string, string> {
  let client = "ANDROID";
  try {
    client = new URL(url).searchParams.get("c") ?? client;
  } catch {
    // Keep the Android headers; the URL came from the resolver.
  }
  const profile = CLIENT_HEADERS[client] ?? CLIENT_HEADERS["ANDROID"]!;
  return {
    "user-agent": profile.userAgent,
    origin: profile.origin,
    referer: `${profile.origin}/`,
    accept: "*/*",
  };
}

// A signed URL names the address that resolved it, and Cloudflare may send the
// download from another one of its addresses; the same block usually answers on
// a retry.
async function fetchAudioChunk(
  url: string,
  headers: Record<string, string>,
  range: string,
): Promise<Response | null> {
  // The signed URL names the address that resolved it, and Cloudflare may send
  // each subrequest from a different address of its pool; more attempts give
  // the download a better chance to land on the right one.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { ...headers, range },
        redirect: "follow",
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok || response.status === 206) return response;
      if (response.status !== 403 && response.status !== 410 && response.status < 500) {
        console.error("[marea] audio download", response.status);
        return null;
      }
      await response.arrayBuffer().catch(() => undefined);
    } catch {
      // Network hiccup on a bounded range: retry it.
    }
    if (attempt < 7) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(250 * (attempt + 1), 1_500)));
    }
  }
  return null;
}

async function downloadAudioStream(stream: ResolvedAudioStream): Promise<ArrayBuffer | null> {
  const headers = googlevideoHeaders(stream.url);
  const parts: Uint8Array[] = [];
  let total = stream.contentLength ?? 0;
  let offset = 0;
  for (let round = 0; round < 80; round += 1) {
    const end =
      total > 0 ? Math.min(offset + DOWNLOAD_CHUNK - 1, total - 1) : offset + DOWNLOAD_CHUNK - 1;
    const response = await fetchAudioChunk(stream.url, headers, `bytes=${offset}-${end}`);
    if (!response) {
      console.error("[marea] audio download failed at", offset);
      return null;
    }
    const contentRange = response.headers.get("content-range");
    const size = contentRange ? /\/(\d+)$/.exec(contentRange)?.[1] : undefined;
    if (size) total = Number(size) || total;
    const chunk = new Uint8Array(await response.arrayBuffer());
    if (!chunk.byteLength) break;
    if (response.status === 200) {
      // The server ignored the Range and sent the whole file. It replaces the
      // chunks already read: keeping both would store the song twice and add
      // the duplicated length to the duration.
      parts.length = 0;
      parts.push(chunk);
      total = chunk.byteLength;
      offset = chunk.byteLength;
      if (offset > MAX_AUDIO_BYTES) return null;
      break;
    }
    parts.push(chunk);
    offset += chunk.byteLength;
    if (offset > MAX_AUDIO_BYTES) return null;
    if (total > 0 && offset >= total) break;
    if (total === 0 && chunk.byteLength < DOWNLOAD_CHUNK) break;
  }
  if (!offset) return null;
  // A short read that never reached the size announced by Content-Range must
  // not be stored: it would be cached as the whole song and play cut off.
  if (total > 0 && offset < total) {
    console.error("[marea] audio download incomplete", `${offset}/${total}`);
    return null;
  }
  const bytes = new Uint8Array(offset);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  return bytes.buffer;
}

async function resolveStream(id: string, codec?: "opus" | "aac"): Promise<ResolvedAudioStream> {
  const videoId = toVideoId(id);
  if (videoId) {
    try {
      const stored = await hasStoredAudio(videoId);
      if (stored !== null) return storedStream(videoId, stored || undefined);
    } catch (error) {
      console.error("[marea] audio store head", error instanceof Error ? error.message : error);
    }
  }
  // Resolve AAC so the stored copy is playable on every phone, and keep the
  // bytes once so later plays never depend on YouTube again.
  let direct: ResolvedAudioStream | null = null;
  try {
    const stream = await resolveDirectAudioStream(id, AbortSignal.timeout(20_000), "aac");
    direct = stream;
    if (videoId && stream.codec === "aac") {
      const bytes = await downloadAudioStream(stream);
      if (bytes) {
        try {
          await writeStoredAudio(videoId, bytes);
          return storedStream(videoId, bytes.byteLength, true);
        } catch (error) {
          console.error("[marea] audio store put", error instanceof Error ? error.message : error);
        }
      }
    }
  } catch (error) {
    console.error("[marea] direct stream", error instanceof Error ? error.message : error);
  }
  // A direct URL that could not be saved is tied to the Worker's address and
  // expires, so a stored copy (home resolver or Cloudflare browser) is the
  // better answer whenever one can be made.
  const stored = await ingestedStream(id);
  if (stored) return stored;
  // iOS cannot decode the Opus/WebM stream, so a caller that asked for AAC
  // only gets a URL once it is really AAC.
  if (direct && (codec !== "aac" || direct.codec === "aac")) return direct;
  const fallback = await resolveDirectAudioStream(id, AbortSignal.timeout(20_000), codec);
  if (codec === "aac" && fallback.codec !== "aac") {
    throw new YouTubeAudioError("No AAC audio stream available.");
  }
  return fallback;
}

// Public music catalog (search, tracks, albums, artists, playlists, radio), read
// from YouTube Music. Holds no user data.
export const catalogCall = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => catalogSchema.parse(input))
  .handler(
    async ({ data }): Promise<{ ok: true; json: string } | { ok: false; status: number }> => {
      setResponseHeader("Cache-Control", "no-store");
      try {
        let result: unknown;
        switch (data.op) {
          case "search":
            result = { items: await innertubeCatalog.search(data.q, data.type) };
            break;
          case "track":
            result = await innertubeCatalog.getTrack(data.id);
            break;
          case "stream": {
            // Cloud resolver first: Cloudflare's browser downloads the song from
            // its own address and stores it, so no home machine has to be on.
            // The home poller through the broker stays as a fallback.
            const stored = await storedStreamFor(data.id);
            result =
              stored ??
              (await ingestedStream(data.id)) ??
              (await brokerStream(data.id)) ??
              resolverStream(data.id, data.codec) ??
              (await resolveStream(data.id, data.codec));
            break;
          }
          case "radio":
            result = await innertubeCatalog.getRadio(data.id, { k: data.k });
            break;
          case "album":
            result = await innertubeCatalog.getAlbum(data.id);
            break;
          case "artist":
            result = await innertubeCatalog.getArtist(data.id);
            break;
          case "playlist":
            result = await innertubeCatalog.getPlaylist(data.id);
            break;
          case "link":
            result = await resolveMusicLink(data.url, AbortSignal.timeout(10_000));
            break;
          case "discovery":
            result = await discoveryTracks({
              artists: data.artists,
              genres: data.genres,
              seeds: data.seeds,
              limit: data.limit,
              signal: AbortSignal.timeout(20_000),
            });
            break;
        }
        return { ok: true, json: JSON.stringify(result) };
      } catch (error) {
        // The response only carries a status, so the reason has to be logged or
        // a failing resolver is impossible to diagnose from production.
        console.error("[marea] catalog", data.op, error instanceof Error ? error.message : error);
        return {
          ok: false,
          status:
            error instanceof InnertubeError
              ? error.status
              : error instanceof YouTubeAudioError
                ? 502
                : error instanceof MusicLinkError
                  ? error.code === "unreachable"
                    ? 502
                    : 422
                  : 500,
        };
      }
    },
  );
