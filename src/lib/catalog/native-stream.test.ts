import { describe, expect, it, vi } from "vitest";
import { resolveNativeStream } from "./native-stream";

const RAW = "https://rr1---sn-x.googlevideo.com/videoplayback?expire=1&ip=1.2.3.4&itag=140&sig=abc";

function installBridge(payload: unknown, status = 200) {
  const post = vi.fn(async () => ({ status, data: payload }));
  (globalThis as unknown as { window?: unknown }).window = {
    Capacitor: { isNativePlatform: () => true, Plugins: { CapacitorHttp: { post } } },
  };
  return post;
}

function removeBridge() {
  delete (globalThis as unknown as { window?: unknown }).window;
}

describe("resolveNativeStream", () => {
  it("uses the native bridge and hands the relay a bounded-range URL", async () => {
    const post = installBridge({
      playabilityStatus: { status: "OK" },
      streamingData: {
        adaptiveFormats: [
          { itag: 251, url: RAW.replace("140", "251"), mimeType: "audio/webm", bitrate: 136_000 },
          { itag: 140, url: RAW, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130_677 },
        ],
      },
    });
    const stream = await resolveNativeStream("JseJETvMtHY", "aac");
    expect(stream?.url).toBe(`/api/audio?u=${encodeURIComponent(RAW)}`);
    expect(stream?.mimeType).toBe("audio/mp4");
    expect(stream?.codec).toBe("aac");
    expect(stream?.itag).toBe(140);
    expect(post).toHaveBeenCalledOnce();
    removeBridge();
  });

  it("prefers Opus when asked for it", async () => {
    installBridge({
      playabilityStatus: { status: "OK" },
      streamingData: {
        adaptiveFormats: [
          { itag: 140, url: RAW, mimeType: "audio/mp4", bitrate: 130_677 },
          { itag: 251, url: RAW.replace("140", "251"), mimeType: "audio/webm", bitrate: 136_000 },
        ],
      },
    });
    const stream = await resolveNativeStream("yt:JseJETvMtHY", "opus");
    expect(stream?.itag).toBe(251);
    expect(stream?.codec).toBe("opus");
    removeBridge();
  });

  it("stays out of the way without the bridge or when YouTube refuses", async () => {
    removeBridge();
    expect(await resolveNativeStream("JseJETvMtHY", "aac")).toBeNull();
    installBridge({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "bot" } });
    expect(await resolveNativeStream("JseJETvMtHY", "aac")).toBeNull();
    removeBridge();
  });
});
