import { asArray, asRecord } from "../json";

// Direct audio from YouTube, resolved on the server. The browser never sees the
// player API response; it only receives the signed googlevideo URL, which then
// plays through /api/audio so the Web Audio equalizer can process it.
//
// VISIONOS returns uncapped progressive audio when it is accompanied by a public
// visitor id. The ANDROID client is kept as a fallback for the cases where
// YouTube asks VISIONOS for a sign-in check.
export interface ResolvedAudioStream {
  url: string;
  mimeType: string;
  codec: "opus" | "aac";
  bitrate: number;
  itag: number;
  expiresAt: string | null;
  contentLength?: number;
}

interface PlaybackProfile {
  clientName: string;
  clientVersion: string;
  clientIdHeader: string;
  origin: string;
  userAgent: string;
  extraContext: Record<string, string | number>;
}

const ANDROID_PROFILE: PlaybackProfile = {
  clientName: "ANDROID",
  clientVersion: "20.10.38",
  clientIdHeader: "3",
  origin: "https://www.youtube.com",
  userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
  extraContext: {
    osName: "Android",
    osVersion: "14",
    androidSdkVersion: 34,
  },
};

const VISIONOS_PROFILE: PlaybackProfile = {
  clientName: "VISIONOS",
  clientVersion: "1.04",
  clientIdHeader: "101",
  origin: "https://music.youtube.com",
  userAgent:
    "com.google.visionos.youtube/1.04(RealityDevice17,1; U; CPU visionOS 26_6_0 like Mac OS X; en_US)",
  extraContext: {
    osName: "visionOS",
    osVersion: "26.6.0.23O770",
    deviceMake: "Apple",
    deviceModel: "RealityDevice17,1",
    platform: "MOBILE",
  },
};

const ANDROID_VR_PROFILE: PlaybackProfile = {
  clientName: "ANDROID_VR",
  clientVersion: "1.65.10",
  clientIdHeader: "28",
  origin: "https://www.youtube.com",
  userAgent:
    "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
  extraContext: {
    osName: "Android",
    osVersion: "12L",
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    androidSdkVersion: 32,
    buildId: "SQ3A.220605.009.A1",
    packageName: "com.google.android.apps.youtube.vr.oculus",
  },
};

// YouTube gates clients one by one, and the gate depends on the address the
// request comes from: from a Worker's datacenter IP the living-room and simple
// embedded clients answer "Sign in to confirm you're not a bot" or "YouTube is
// no longer supported in this application". The mobile app clients (ANDROID,
// IOS) are the ones that still hand out plain audio URLs there, so they lead the
// list and the rest stay as a second chance for when a version gets gated.
const IOS_PROFILE: PlaybackProfile = {
  clientName: "IOS",
  clientVersion: "20.10.4",
  clientIdHeader: "5",
  origin: "https://www.youtube.com",
  userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)",
  extraContext: {
    deviceMake: "Apple",
    deviceModel: "iPhone16,2",
    osName: "iPhone",
    osVersion: "18.3.2.22D82",
  },
};

const PROFILES: readonly PlaybackProfile[] = [
  ANDROID_PROFILE,
  IOS_PROFILE,
  VISIONOS_PROFILE,
  ANDROID_VR_PROFILE,
];

// YouTube Music's web client (WEB_REMIX) is the one the Cloudflare browser opens,
// so the attestation token and visitor identity minted there belong to it. Its
// version comes from the page that minted the token. youtube.com's own WEB
// client is SABR-only now and hands out no audio URL at all.
const WEB_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const WEB_REMIX_CLIENT_VERSION = "1.20260707.12.00";

function webRemixProfile(clientVersion?: string): PlaybackProfile {
  return {
    clientName: "WEB_REMIX",
    clientVersion: clientVersion || WEB_REMIX_CLIENT_VERSION,
    clientIdHeader: "67",
    origin: "https://music.youtube.com",
    userAgent: WEB_USER_AGENT,
    extraContext: {},
  };
}

const PREFERRED_ITAGS = [251, 140, 250, 249, 139];
const REQUEST_TIMEOUT_MS = 8_000;
const VISITOR_TTL_MS = 5.5 * 60 * 60 * 1000;
const VISITOR_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

let cachedVisitor: { value: string; expiresAt: number } | null = null;
let pendingVisitor: Promise<string> | null = null;

export class YouTubeAudioError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "YouTubeAudioError";
  }
}

export function toVideoId(trackId: string): string | null {
  const videoId = trackId.replace(/^yt:/, "");
  return /^[a-zA-Z0-9_-]{11}$/.test(videoId) ? videoId : null;
}

interface AudioFormat {
  itag: number;
  url: string;
  mimeType: string;
  bitrate: number;
  contentLength?: number;
}

function toAudioFormat(value: unknown): AudioFormat | null {
  const format = asRecord(value);
  if (!format) return null;
  const { itag, url, mimeType } = format;
  if (
    typeof itag !== "number" ||
    typeof url !== "string" ||
    typeof mimeType !== "string" ||
    !mimeType.startsWith("audio/")
  ) {
    return null;
  }
  const bitrate =
    typeof format["bitrate"] === "number"
      ? format["bitrate"]
      : Number(format["averageBitrate"]) || 0;
  const contentLength = Number(format["contentLength"]);
  return {
    itag,
    url,
    mimeType,
    bitrate,
    ...(Number.isFinite(contentLength) && contentLength > 0 ? { contentLength } : {}),
  };
}

export function extractAudioFormats(playerResponse: unknown): AudioFormat[] {
  const streamingData = asRecord(asRecord(playerResponse)?.["streamingData"]);
  return asArray(streamingData?.["adaptiveFormats"])
    .map(toAudioFormat)
    .filter((format): format is AudioFormat => Boolean(format));
}

export function selectBestAudioFormat(
  formats: AudioFormat[],
  preferredCodec?: "opus" | "aac",
): AudioFormat | null {
  if (!formats.length) return null;
  const order = preferredCodec === "aac" ? [140, 139, 251, 250, 249] : PREFERRED_ITAGS;
  for (const itag of order) {
    const match = formats.find((format) => format.itag === itag);
    if (match) return match;
  }
  return [...formats].sort((a, b) => b.bitrate - a.bitrate)[0] ?? null;
}

function expiryFromUrl(url: string): string | null {
  try {
    const expire = Number(new URL(url).searchParams.get("expire"));
    return Number.isFinite(expire) && expire > 0 ? new Date(expire * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

export function toResolvedStream(format: AudioFormat): ResolvedAudioStream {
  const isOpus = format.mimeType.includes("opus") || format.mimeType.includes("webm");
  return {
    url: format.url,
    mimeType: format.mimeType.split(";")[0]?.trim() || "audio/webm",
    codec: isOpus ? "opus" : "aac",
    bitrate: format.bitrate || 160_000,
    itag: format.itag,
    expiresAt: expiryFromUrl(format.url),
    ...(format.contentLength ? { contentLength: format.contentLength } : {}),
  };
}

function playabilityError(playerResponse: unknown): string | null {
  const status = asRecord(asRecord(playerResponse)?.["playabilityStatus"]);
  if (!status || status["status"] === "OK") return null;
  const reason = status["reason"];
  return typeof reason === "string" && reason
    ? reason
    : `Playability status ${String(status["status"])}`;
}

async function getVisitorData(force = false): Promise<string> {
  if (!force && cachedVisitor && cachedVisitor.expiresAt > Date.now()) {
    return cachedVisitor.value;
  }
  if (!force && pendingVisitor) return pendingVisitor;
  pendingVisitor = (async () => {
    try {
      const response = await fetch("https://www.youtube.com/?hl=en&gl=US", {
        headers: {
          "user-agent": VISITOR_USER_AGENT,
          "accept-language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(6_000),
      });
      const html = await response.text();
      const visitor = html.match(/"visitorData":"([^"]+)"/)?.[1] ?? "";
      if (visitor) {
        cachedVisitor = { value: visitor, expiresAt: Date.now() + VISITOR_TTL_MS };
      }
      return visitor;
    } catch {
      return cachedVisitor?.value ?? "";
    } finally {
      pendingVisitor = null;
    }
  })();
  return pendingVisitor;
}

async function resolveWithProfile(
  videoId: string,
  profile: PlaybackProfile,
  visitorData: string,
  preferredCodec?: "opus" | "aac",
  signal?: AbortSignal,
  poToken?: string,
  cookie?: string,
): Promise<ResolvedAudioStream> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(`${profile.origin}/youtubei/v1/player?prettyPrint=false`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": profile.userAgent,
        origin: profile.origin,
        "x-youtube-client-name": profile.clientIdHeader,
        "x-youtube-client-version": profile.clientVersion,
        "x-origin": profile.origin,
        ...(visitorData ? { "x-goog-visitor-id": visitorData } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
        // The attestation a browser minted: with it the player is served instead
        // of being asked to sign in.
        ...(poToken ? { serviceIntegrityDimensions: { poToken } } : {}),
        context: {
          client: {
            clientName: profile.clientName,
            clientVersion: profile.clientVersion,
            hl: "en",
            gl: "US",
            ...(visitorData ? { visitorData } : {}),
            ...profile.extraContext,
          },
          user: { lockedSafetyMode: false },
        },
      }),
      signal: combined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new YouTubeAudioError(`${profile.clientName} is unreachable.`);
  }
  if (!response.ok) {
    throw new YouTubeAudioError(`${profile.clientName} answered HTTP ${response.status}.`);
  }
  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    throw new YouTubeAudioError(`${profile.clientName} returned invalid JSON.`);
  }
  const unplayable = playabilityError(payload);
  if (unplayable) throw new YouTubeAudioError(unplayable);
  const best = selectBestAudioFormat(extractAudioFormats(payload), preferredCodec);
  if (!best) {
    throw new YouTubeAudioError(`${profile.clientName} returned no direct audio formats.`);
  }
  return toResolvedStream(best);
}

// Every resolution is a request that YouTube may answer with a sign-in check,
// and each track a listener plays is usually played again (repeats, the back
// button, the same song from another screen). Keeping a resolved URL warm for
// the life of the isolate turns those into no requests at all.
const STREAM_CACHE_MS = 90 * 60 * 1000;
const CACHE_LIMIT = 300;
const streamCache = new Map<string, { stream: ResolvedAudioStream; expiresAt: number }>();

function cachedStream(key: string): ResolvedAudioStream | null {
  const hit = streamCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    streamCache.delete(key);
    return null;
  }
  return hit.stream;
}

function cacheStream(key: string, stream: ResolvedAudioStream) {
  const urlExpiry = stream.expiresAt ? Date.parse(stream.expiresAt) - 5 * 60 * 1000 : 0;
  const expiresAt = Math.min(Date.now() + STREAM_CACHE_MS, urlExpiry || Infinity);
  if (expiresAt <= Date.now()) return;
  if (streamCache.size >= CACHE_LIMIT) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
  streamCache.set(key, { stream, expiresAt });
}

function withPot(stream: ResolvedAudioStream, pot?: string): ResolvedAudioStream {
  if (!pot) return stream;
  try {
    const url = new URL(stream.url);
    if (!url.searchParams.get("pot")) url.searchParams.set("pot", pot);
    return { ...stream, url: url.toString() };
  } catch {
    return stream;
  }
}

export interface StreamIntegrity {
  poToken?: string;
  pot?: string;
  visitorData: string;
  clientVersion?: string;
  cookie?: string;
}

export async function resolveDirectAudioStream(
  trackId: string,
  signal?: AbortSignal,
  preferredCodec?: "opus" | "aac",
  integrity?: StreamIntegrity,
): Promise<ResolvedAudioStream> {
  const videoId = toVideoId(trackId);
  if (!videoId) throw new YouTubeAudioError("Not a YouTube video.");
  const cacheKey = `${videoId}:${preferredCodec ?? "any"}`;
  const cached = cachedStream(cacheKey);
  if (cached) return cached;
  const failures: string[] = [];
  let visitorData = integrity?.visitorData || (await getVisitorData());
  // A browser-minted attestation belongs to the web client, so it is tried
  // first and only there. The other clients keep their plain request path.
  if (integrity && (integrity.poToken || integrity.pot)) {
    try {
      const stream = await resolveWithProfile(
        videoId,
        webRemixProfile(integrity.clientVersion),
        integrity.visitorData || visitorData,
        preferredCodec,
        signal,
        integrity.poToken || undefined,
        integrity.cookie,
      );
      const result = withPot(stream, integrity.pot);
      cacheStream(cacheKey, result);
      return result;
    } catch (error) {
      if (signal?.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`WEB_REMIX: ${message}`);
    }
  }
  // A refresh costs a full page load and hands the next request a brand new
  // identity, which is itself a bot-check trigger. One per resolution, at most.
  let refreshed = false;
  for (const profile of PROFILES) {
    try {
      const stream = await resolveWithProfile(
        videoId,
        profile,
        visitorData,
        preferredCodec,
        signal,
      );
      cacheStream(cacheKey, stream);
      return stream;
    } catch (error) {
      if (signal?.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${profile.clientName}: ${message}`);
      // A stale visitor id is the usual cause of the sign-in check. Refresh it
      // once for the next profile instead of failing the whole resolution.
      // A token that did not help is not worth refreshing a second time.
      if (!refreshed && !integrity && visitorData && /sign in|login|bot|confirm/i.test(message)) {
        refreshed = true;
        visitorData = await getVisitorData(true);
      }
    }
  }
  throw new YouTubeAudioError(`No direct audio stream (${failures.join("; ")}).`);
}
