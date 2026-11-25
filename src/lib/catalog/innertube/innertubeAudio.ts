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

// VISIONOS is preferred because ANDROID streams can be capped around the first
// megabyte by YouTube. A visitor id from the public page keeps VISIONOS out of
// the bot-check wall without needing an account.
const PROFILES: readonly PlaybackProfile[] = [
  VISIONOS_PROFILE,
  ANDROID_PROFILE,
];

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
    ...(Number.isFinite(contentLength) && contentLength > 0
      ? { contentLength }
      : {}),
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
  const order =
    preferredCodec === "aac"
      ? [140, 139, 251, 250, 249]
      : PREFERRED_ITAGS;
  for (const itag of order) {
    const match = formats.find((format) => format.itag === itag);
    if (match) return match;
  }
  return [...formats].sort((a, b) => b.bitrate - a.bitrate)[0] ?? null;
}

function expiryFromUrl(url: string): string | null {
  try {
    const expire = Number(new URL(url).searchParams.get("expire"));
    return Number.isFinite(expire) && expire > 0
      ? new Date(expire * 1000).toISOString()
      : null;
  } catch {
    return null;
  }
}

export function toResolvedStream(format: AudioFormat): ResolvedAudioStream {
  const isOpus =
    format.mimeType.includes("opus") || format.mimeType.includes("webm");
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
): Promise<ResolvedAudioStream> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal
    ? AbortSignal.any([signal, timeout])
    : timeout;
  let response: Response;
  try {
    response = await fetch(
      `${profile.origin}/youtubei/v1/player?prettyPrint=false`,
      {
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
        },
        body: JSON.stringify({
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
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
      },
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new YouTubeAudioError(`${profile.clientName} is unreachable.`);
  }
  if (!response.ok) {
    throw new YouTubeAudioError(
      `${profile.clientName} answered HTTP ${response.status}.`,
    );
  }
  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    throw new YouTubeAudioError(
      `${profile.clientName} returned invalid JSON.`,
    );
  }
  const unplayable = playabilityError(payload);
  if (unplayable) throw new YouTubeAudioError(unplayable);
  const best = selectBestAudioFormat(
    extractAudioFormats(payload),
    preferredCodec,
  );
  if (!best) {
    throw new YouTubeAudioError(
      `${profile.clientName} returned no direct audio formats.`,
    );
  }
  return toResolvedStream(best);
}

export async function resolveDirectAudioStream(
  trackId: string,
  signal?: AbortSignal,
  preferredCodec?: "opus" | "aac",
): Promise<ResolvedAudioStream> {
  const videoId = toVideoId(trackId);
  if (!videoId) throw new YouTubeAudioError("Not a YouTube video.");
  const failures: string[] = [];
  let visitorData = await getVisitorData();
  for (const profile of PROFILES) {
    try {
      return await resolveWithProfile(
        videoId,
        profile,
        visitorData,
        preferredCodec,
        signal,
      );
    } catch (error) {
      if (signal?.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${profile.clientName}: ${message}`);
      // A stale visitor id is the usual cause of the sign-in check. Refresh it
      // once for the next profile instead of failing the whole resolution.
      if (visitorData && /sign in|login|bot|confirm/i.test(message)) {
        visitorData = await getVisitorData(true);
      }
    }
  }
  throw new YouTubeAudioError(
    `No direct audio stream (${failures.join("; ")}).`,
  );
}
