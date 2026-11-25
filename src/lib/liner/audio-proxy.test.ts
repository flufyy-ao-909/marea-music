import { describe, expect, it } from "vitest";
import { isAllowedAudioUrl, upstreamRange } from "./audio-proxy";

describe("audio relay", () => {
  it("relays presigned Liner R2 audio", () => {
    expect(isAllowedAudioUrl("https://abc.r2.cloudflarestorage.com/audio/x.webm?X-Amz-Signature=1&X-Amz-Expires=600")).toBe(true);
  });
  it("relays signed googlevideo audio", () => {
    expect(isAllowedAudioUrl("https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&sig=abc")).toBe(true);
    expect(isAllowedAudioUrl("https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&lsig=abc")).toBe(true);
  });
  it("bounds open-ended googlevideo ranges but keeps closed ones", () => {
    expect(upstreamRange("bytes=0-", true)).toBe("bytes=0-262143");
    expect(upstreamRange("bytes=1024-", true)).toBe("bytes=1024-263167");
    expect(upstreamRange("bytes=0-2047", true)).toBe("bytes=0-2047");
    expect(upstreamRange("bytes=0-", false)).toBe("bytes=0-");
    expect(upstreamRange(null, true)).toBeUndefined();
    expect(upstreamRange("bytes=10-2", true)).toBeUndefined();
    expect(upstreamRange("items=0-1", true)).toBeUndefined();
  });
  it("refuses any other destination", () => {
    for (const u of [
      "https://example.com/a?X-Amz-Signature=1",
      "http://abc.r2.cloudflarestorage.com/a?X-Amz-Signature=1",
      "https://abc.r2.cloudflarestorage.com.evil.com/a?X-Amz-Signature=1",
      "https://abc.r2.cloudflarestorage.com/a",
      "https://user:pw@abc.r2.cloudflarestorage.com/a?X-Amz-Signature=1",
      "https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1",
      "https://rr3---sn-abc.googlevideo.com.evil.com/videoplayback?expire=1&sig=abc",
      "http://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&sig=abc",
      "not a url",
    ]) expect(isAllowedAudioUrl(u)).toBe(false);
  });
});
