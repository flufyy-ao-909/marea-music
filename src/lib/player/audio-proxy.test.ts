import { describe, expect, it } from "vitest";
import { isAllowedAudioUrl, upstreamRange } from "./audio-proxy";

describe("audio relay", () => {
  it("relays signed googlevideo audio", () => {
    expect(
      isAllowedAudioUrl("https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&sig=abc"),
    ).toBe(true);
    expect(
      isAllowedAudioUrl("https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&lsig=abc"),
    ).toBe(true);
  });
  it("relays licensed Audius and Jamendo streams", () => {
    expect(isAllowedAudioUrl("https://api.audius.co/v1/tracks/95v60YM/stream?app_name=Marea")).toBe(
      true,
    );
    expect(isAllowedAudioUrl("https://prod-1.storage.jamendo.com/?trackid=1&format=mp32")).toBe(
      true,
    );
    expect(isAllowedAudioUrl("https://api.audius.co/v1/tracks/95v60YM/related")).toBe(false);
    expect(isAllowedAudioUrl("https://api.audius.co.evil.com/v1/tracks/95v60YM/stream")).toBe(false);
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
      "http://rr3---sn-abc.googlevideo.com/videoplayback?expire=1&sig=abc",
      "https://rr3---sn-abc.googlevideo.com.evil.com/videoplayback?expire=1&sig=abc",
      "https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1",
      "https://user:pw@rr3---sn-abc.googlevideo.com/videoplayback?expire=1&sig=abc",
      "not a url",
    ])
      expect(isAllowedAudioUrl(u)).toBe(false);
  });
});
