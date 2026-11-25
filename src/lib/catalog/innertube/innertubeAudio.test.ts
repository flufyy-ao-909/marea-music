import { describe, expect, it } from "vitest";
import {
  extractAudioFormats,
  selectBestAudioFormat,
  toResolvedStream,
  toVideoId,
} from "./innertubeAudio";

const opus = {
  itag: 251,
  url: "https://rr1.googlevideo.com/videoplayback?expire=1893456000&sig=x",
  mimeType: 'audio/webm; codecs="opus"',
  bitrate: 132_000,
  contentLength: "4096",
};
const aac = {
  itag: 140,
  url: "https://rr1.googlevideo.com/videoplayback?expire=1893456000&sig=x",
  mimeType: 'audio/mp4; codecs="mp4a.40.2"',
  bitrate: 129_000,
};

describe("innertube audio", () => {
  it("accepts youtube ids and rejects other catalogue ids", () => {
    expect(toVideoId("4NRXx6U8ABQ")).toBe("4NRXx6U8ABQ");
    expect(toVideoId("yt:4NRXx6U8ABQ")).toBe("4NRXx6U8ABQ");
    expect(toVideoId("spotify:track:123")).toBeNull();
  });

  it("reads audio-only adaptive formats and prefers opus", () => {
    const formats = extractAudioFormats({
      streamingData: {
        adaptiveFormats: [aac, { itag: 18, url: "https://x", mimeType: "video/mp4" }, opus],
      },
    });
    expect(formats).toHaveLength(2);
    expect(selectBestAudioFormat(formats)?.itag).toBe(251);
    expect(selectBestAudioFormat(formats, "aac")?.itag).toBe(140);
  });

  it("keeps expiry and codec metadata", () => {
    const [format] = extractAudioFormats({ streamingData: { adaptiveFormats: [opus] } });
    expect(format).toBeDefined();
    const stream = toResolvedStream(format!);
    expect(stream).toMatchObject({
      itag: 251,
      codec: "opus",
      mimeType: "audio/webm",
      contentLength: 4096,
    });
    expect(stream.expiresAt).toBe("2030-01-01T00:00:00.000Z");
  });

  it("returns null when there is no direct audio url", () => {
    const formats = extractAudioFormats({
      streamingData: { adaptiveFormats: [{ ...opus, url: undefined }] },
    });
    expect(formats).toHaveLength(0);
    expect(selectBestAudioFormat([])).toBeNull();
  });
});
