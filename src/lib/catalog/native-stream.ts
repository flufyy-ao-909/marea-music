// Inside the app wrapper the page can ask YouTube itself: Capacitor's native
// HTTP plugin sends the request from the phone's own address, which YouTube does
// not bot-check, and the same-origin policy never applies. A browser cannot do
// this — the player API answers 403 with no CORS headers — so everything here
// requires the native bridge and returns null without it.
//
// The URL that comes back is played through /api/audio: signed googlevideo URLs
// reject the open-ended `Range: bytes=0-` a media element starts with, and the
// relay is what bounds it.
import { audioProxyUrl } from "@/lib/player/audio-proxy";
import type { CatalogAudioStream } from "./catalog";
import { asArray, asRecord } from "./json";

const CLIENT = {
  name: "ANDROID",
  version: "20.10.38",
  id: "3",
  userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
  context: { osName: "Android", osVersion: "14", androidSdkVersion: 34 },
};

// itag 140/139 are AAC (the only thing iOS decodes), 251/250/249 the Opus ones.
const FORMAT_ORDER = {
  aac: [140, 139, 251, 250, 249],
  opus: [251, 250, 249, 140, 139],
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

interface CapacitorHttpPlugin {
  post(options: {
    url: string;
    headers?: Record<string, string>;
    data?: unknown;
    connectTimeout?: number;
    readTimeout?: number;
  }): Promise<{ status: number; data: unknown }>;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, unknown>;
}

function nativeHttp(): CapacitorHttpPlugin | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  if (!bridge?.isNativePlatform?.()) return null;
  const plugin = bridge.Plugins?.["CapacitorHttp"] as CapacitorHttpPlugin | undefined;
  return typeof plugin?.post === "function" ? plugin : null;
}

// Cheap check for callers that want to know whether the wrapper is in charge.
export function canResolveNatively(): boolean {
  return Boolean(nativeHttp());
}

function pickFormat(payload: unknown, codec: "opus" | "aac") {
  const streaming = asRecord(asRecord(payload)?.["streamingData"]);
  const formats = asArray(streaming?.["adaptiveFormats"])
    .map((value) => asRecord(value))
    .filter((format): format is Record<string, unknown> => Boolean(format))
    .filter((format) => String(format["mimeType"] ?? "").startsWith("audio/"));
  for (const itag of FORMAT_ORDER[codec]) {
    const match = formats.find((format) => format["itag"] === itag);
    if (match && typeof match["url"] === "string") return match;
  }
  const byBitrate = formats
    .filter((format) => typeof format["url"] === "string")
    .sort((a, b) => Number(b["bitrate"]) - Number(a["bitrate"]));
  return byBitrate[0] ?? null;
}

export async function resolveNativeStream(
  id: string,
  codec: "opus" | "aac" = "opus",
): Promise<CatalogAudioStream | null> {
  const plugin = nativeHttp();
  const videoId = id.replace(/^yt:/, "");
  if (!plugin || !VIDEO_ID.test(videoId)) return null;
  let payload: unknown;
  try {
    const response = await plugin.post({
      url: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": CLIENT.userAgent,
        "x-youtube-client-name": CLIENT.id,
        "x-youtube-client-version": CLIENT.version,
      },
      data: {
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
        context: {
          client: {
            clientName: CLIENT.name,
            clientVersion: CLIENT.version,
            hl: "en",
            gl: "US",
            ...CLIENT.context,
          },
          user: { lockedSafetyMode: false },
        },
      },
      connectTimeout: 10_000,
      readTimeout: 15_000,
    });
    if (response.status !== 200) return null;
    payload = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
  } catch {
    // A refused request just means the Worker keeps resolving.
    return null;
  }
  if (asRecord(asRecord(payload)?.["playabilityStatus"])?.["status"] !== "OK") return null;
  const format = pickFormat(payload, codec);
  if (!format) return null;
  const mimeType =
    String(format["mimeType"] ?? "audio/mp4")
      .split(";")[0]
      ?.trim() || "audio/mp4";
  const opus = mimeType.includes("opus") || mimeType.includes("webm");
  return {
    url: audioProxyUrl(String(format["url"])),
    mimeType,
    codec: opus ? "opus" : "aac",
    bitrate: Number(format["bitrate"]) || 128_000,
    itag: Number(format["itag"]),
    expiresAt: null,
  };
}
