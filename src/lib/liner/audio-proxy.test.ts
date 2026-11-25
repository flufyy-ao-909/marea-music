import { describe, expect, it } from "vitest";
import { isAllowedAudioUrl } from "./audio-proxy";

describe("audio relay", () => {
  it("relays presigned Liner R2 audio", () => {
    expect(isAllowedAudioUrl("https://abc.r2.cloudflarestorage.com/audio/x.webm?X-Amz-Signature=1&X-Amz-Expires=600")).toBe(true);
  });
  it("refuses any other destination", () => {
    for (const u of [
      "https://example.com/a?X-Amz-Signature=1",
      "http://abc.r2.cloudflarestorage.com/a?X-Amz-Signature=1",
      "https://abc.r2.cloudflarestorage.com.evil.com/a?X-Amz-Signature=1",
      "https://abc.r2.cloudflarestorage.com/a",
      "https://user:pw@abc.r2.cloudflarestorage.com/a?X-Amz-Signature=1",
      "not a url",
    ]) expect(isAllowedAudioUrl(u)).toBe(false);
  });
});
