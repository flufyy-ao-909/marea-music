import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl, setResponseHeader } from "@tanstack/react-start/server";
import { catalogSchema } from "./catalog-schema";
import { innertubeCatalog } from "./innertube/innertubeCatalog";
import { browserBinding, browserDownload } from "./browser-stream";
import { audioStorageAvailable, hasStoredAudio } from "./audio-store";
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

async function resolveStream(id: string, codec?: "opus" | "aac"): Promise<ResolvedAudioStream> {
  const stored = await ingestedStream(id);
  if (stored) return stored;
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
              resolverStream(data.id, data.codec) ?? (await resolveStream(data.id, data.codec));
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
