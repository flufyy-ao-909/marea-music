import { describe, expect, it } from "vitest";
import { isSkip, shouldReport } from "./telemetry";

describe("listen reporting (same rules as desktop)", () => {
  it("reports a listen after 3 seconds or when the song finished", () => {
    expect(shouldReport(2999, false)).toBe(false);
    expect(shouldReport(3000, false)).toBe(true);
    expect(shouldReport(500, true)).toBe(true);
  });
  it("counts a listen under 30 seconds that did not finish as a skip", () => {
    expect(isSkip(29_999, false)).toBe(true);
    expect(isSkip(30_000, false)).toBe(false);
    expect(isSkip(10_000, true)).toBe(false);
  });
});
