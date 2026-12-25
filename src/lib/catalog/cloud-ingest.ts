import { getRequestUrl } from "@tanstack/react-start/server";
import { browserBinding, browserDownload } from "./browser-stream";
import { audioInfo, audioStorageAvailable, isStoredAudioFresh } from "./audio-store";
import { toVideoId, type ResolvedAudioStream } from "./innertube/innertubeAudio";

export function storedStream(videoId: string, bytes?: number, wait = false): ResolvedAudioStream {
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

export async function storedStreamFor(id: string): Promise<ResolvedAudioStream | null> {
  const videoId = toVideoId(id);
  if (!videoId) return null;
  const info = await audioInfo(videoId).catch(() => null);
  if (!info || info.available <= 0) return null;
  if (!info.complete && !isStoredAudioFresh(info)) return null;
  return storedStream(videoId, info.total, !info.complete);
}

// The home fetcher (resolver/poller.mjs) connects outward to the broker Worker,
// so the Worker never needs an inbound tunnel to the home connection. When the
// song is not stored, it is enqueued here and the Worker waits for the upload.
// This runs before Browser Run: the home fetcher does not spend the free daily
// browser time and answers in seconds.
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

export async function brokerStream(id: string): Promise<ResolvedAudioStream | null> {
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

const activeDownloads = new Map<string, Promise<boolean>>();

async function downloadAudio(videoId: string): Promise<boolean> {
  const already = await storedStreamFor(videoId);
  if (already) return true;
  const upload = ingestConfig(videoId);
  if (!upload) return false;
  const binding = await browserBinding();
  if (!binding || !(await audioStorageAvailable())) return false;
  const ATTEMPTS = 3;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (Date.now() < browserPausedUntil) return false;
    await browserTurn();
    const ready = await storedStreamFor(videoId);
    if (ready) return true;
    const started = Date.now();
    try {
      const result = await browserDownload(binding, videoId, upload, AbortSignal.timeout(90_000));
      console.log(
        "[marea] cloud resolver",
        videoId,
        result.bytes,
        `${Date.now() - started}ms`,
        `try ${attempt + 1}`,
      );
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[marea] cloud resolver failed ${videoId} try ${attempt + 1}:`, message);
      if (/429|rate limit/i.test(message)) {
        browserPausedUntil = Date.now() + 60_000;
        return false;
      }
    }
  }
  browserPausedUntil = Date.now() + 10_000;
  return false;
}

// A partial download that stopped leaves the stored song unfinished. Restart it:
// the home fetcher first, Browser Run if the home connection does not answer.
export async function repairStoredAudio(id: string): Promise<boolean> {
  const videoId = toVideoId(id);
  if (!videoId) return false;
  const home = await brokerStream(videoId).catch(() => null);
  if (home) return true;
  return prepareStoredAudio(videoId).catch(() => false);
}

export async function prepareStoredAudio(id: string): Promise<boolean> {
  const videoId = toVideoId(id);
  if (!videoId) return false;
  const running = activeDownloads.get(videoId);
  if (running) return running;
  const task = downloadAudio(videoId).finally(() => {
    if (activeDownloads.get(videoId) === task) activeDownloads.delete(videoId);
  });
  activeDownloads.set(videoId, task);
  return task;
}
