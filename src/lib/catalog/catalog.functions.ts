import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl, setResponseHeader } from "@tanstack/react-start/server";
import { catalogSchema } from "./catalog-schema";
import { innertubeCatalog } from "./innertube/innertubeCatalog";
import { browserBinding, browserDownload, browserPoToken, type PoTokenGrant } from "./browser-stream";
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

// Tokens are bound to the video ID, so a grant is only useful for the song it
// was minted for. Caching it still covers a prefetch followed by the play.
const GRANT_TTL_MS = 10 * 60_000;
let cachedGrant: { videoId: string; grant: PoTokenGrant; expiresAt: number } | null = null;
let pendingGrant: { videoId: string; promise: Promise<PoTokenGrant | null> } | null = null;

// Opens the Cloudflare browser for a few seconds so YouTube's own player mints
// its attestation token. With that token, visitor and cookies the Worker asks
// for the audio itself instead of making the browser download the whole song.
async function browserGrant(videoId: string): Promise<PoTokenGrant | null> {
  if (cachedGrant && cachedGrant.videoId === videoId && cachedGrant.expiresAt > Date.now()) {
    return cachedGrant.grant;
  }
  if (pendingGrant && pendingGrant.videoId === videoId) return pendingGrant.promise;
  const binding = await browserBinding();
  if (!binding || !(await audioStorageAvailable())) return null;
  if (Date.now() < browserPausedUntil) return null;
  await browserTurn();
  const entry: { videoId: string; promise: Promise<PoTokenGrant | null> } = {
    videoId,
    promise: Promise.resolve(null),
  };
  entry.promise = (async (): Promise<PoTokenGrant | null> => {
    try {
      const grant = await browserPoToken(binding, videoId, AbortSignal.timeout(45_000));
      cachedGrant = { videoId, grant, expiresAt: Date.now() + GRANT_TTL_MS };
      console.log(
        "[marea] po-token",
        videoId,
        grant.poToken ? "player" : "no-player",
        grant.pot ? "gvs" : "no-gvs",
        grant.audioUrl ? `audio:${grant.audioItag}` : `no-audio:${grant.audioItag || "?"}`,
        grant.visitorData ? "visitor" : "no-visitor",
      );
      return grant;
    } catch (error) {
      const message = error instanceof Error ? error.message : error;
      console.error("[marea] po-token failed", videoId, message);
      // Only a spent browser quota should pause the browser fallback; any other
      // failure still leaves the full in-browser download as the next attempt.
      if (/429|rate limit/i.test(String(message))) {
        browserPausedUntil = Date.now() + 300_000;
      }
      return null;
    } finally {
      if (pendingGrant === entry) pendingGrant = null;
    }
  })();
  pendingGrant = entry;
  return entry.promise;
}

// A Cloudflare browser is the only thing that gets past the bot check on a
// network where YouTube rejects the Worker's own requests. It downloads the
// AAC audio and posts the bytes to the ingest endpoint; the phone then streams
// them from /api/audio.
async function ingestedStream(id: string): Promise<ResolvedAudioStream | null> {
  const videoId = toVideoId(id);
  if (!videoId) return null;
  try {
    const stored = await hasStoredAudio(videoId);
    if (stored !== null) return storedStream(videoId, stored || undefined);
  } catch (error) {
    console.error("[marea] audio store head", error instanceof Error ? error.message : error);
  }
  const upload = ingestConfig(videoId);
  if (!upload) return null;
  const binding = await browserBinding();
  if (!binding || !(await audioStorageAvailable())) return null;
  if (Date.now() < browserPausedUntil) return null;
  await browserTurn();
  try {
    const result = await browserDownload(binding, videoId, upload, AbortSignal.timeout(70_000));
    return storedStream(videoId, result.bytes, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : error;
    console.error("[marea] browser ingest", message);
    browserPausedUntil = Date.now() + (/429|rate limit/i.test(String(message)) ? 300_000 : 60_000);
    return null;
  }
}

// Bounded ranges are what googlevideo accepts from the Worker (the same shape
// the relay uses), so the audio can be fetched in full and stored once instead
// of being relayed on every listen.
const DOWNLOAD_CHUNK = 256 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const CLIENT_HEADERS: Record<string, { userAgent: string; origin: string }> = {
  WEB: {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    origin: "https://www.youtube.com",
  },
  WEB_REMIX: {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    origin: "https://music.youtube.com",
  },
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
  for (let attempt = 0; attempt < 4; attempt += 1) {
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
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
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
    parts.push(chunk);
    offset += chunk.byteLength;
    if (offset > MAX_AUDIO_BYTES) return null;
    if (response.status === 200) {
      total = offset;
      break;
    }
    if (total > 0 && offset >= total) break;
    if (total === 0 && chunk.byteLength < DOWNLOAD_CHUNK) break;
  }
  if (!offset) return null;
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
  // bytes once so later plays never depend on YouTube again. When the bytes
  // cannot be stored, keep the stream as a last resort but still try the other
  // paths first: a stored copy is what survives the lock screen.
  let earlyStream: ResolvedAudioStream | null = null;
  try {
    const stream = await resolveDirectAudioStream(id, AbortSignal.timeout(20_000), "aac");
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
    earlyStream = stream;
  } catch (error) {
    console.error("[marea] direct stream", error instanceof Error ? error.message : error);
  }
  // The Cloudflare browser mints a PO token and the Worker resolves with it,
  // which costs only a few seconds of browser time instead of the download.
  if (videoId) {
    const grant = await browserGrant(videoId);
    if (grant) {
      const store = async (
        stream: ResolvedAudioStream,
        label: string,
      ): Promise<ResolvedAudioStream | null> => {
        const bytes = await downloadAudioStream(stream);
        if (!bytes) {
          console.error("[marea] po-token download failed", videoId, label);
          return null;
        }
        try {
          await writeStoredAudio(videoId, bytes);
          console.log("[marea] po-token stored", videoId, label, bytes.byteLength);
          return storedStream(videoId, bytes.byteLength, true);
        } catch (error) {
          console.error("[marea] audio store put", error instanceof Error ? error.message : error);
          return null;
        }
      };
      // The page already deciphered and signed an AAC URL with its GVS token.
      // Trying it from the Worker first is the shortest path when the signature
      // is not tied to the browser's address.
      if (grant.audioUrl) {
        const fromPage = await store(
          {
            url: grant.audioUrl,
            mimeType: grant.audioMime || "audio/mp4",
            codec: /webm|opus/i.test(grant.audioMime) ? "opus" : "aac",
            bitrate: 128_000,
            itag: grant.audioItag || 140,
            expiresAt: null,
          },
          "page",
        );
        if (fromPage) return fromPage;
      }
      // Otherwise the Worker asks the player itself with the browser's token,
      // visitor and cookies; only plain URLs can be used here (ciphered ones are
      // skipped by the resolver and fall through to the browser download).
      try {
        const stream = await resolveDirectAudioStream(
          id,
          AbortSignal.timeout(20_000),
          "aac",
          {
            poToken: grant.poToken,
            pot: grant.pot,
            visitorData: grant.visitorData,
            clientVersion: grant.clientVersion,
            cookie: grant.cookie,
          },
        );
        const stored = await store(stream, "player");
        if (stored) return stored;
      } catch (error) {
        console.error(
          "[marea] po-token resolve",
          videoId,
          error instanceof Error ? error.message : error,
        );
      }
    }
  }
  const stored = await ingestedStream(id);
  if (stored) return stored;
  if (earlyStream) return earlyStream;
  return resolveDirectAudioStream(id, AbortSignal.timeout(20_000), codec);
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
          case "stream":
            result =
              (await storedStreamFor(data.id)) ??
              (await brokerStream(data.id)) ??
              resolverStream(data.id, data.codec) ??
              (await resolveStream(data.id, data.codec));
            break;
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
