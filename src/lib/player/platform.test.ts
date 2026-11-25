import { afterEach, describe, expect, it } from "vitest";
import { isMobilePlaybackDevice } from "./platform";

const original = {
  userAgent: navigator.userAgent,
  platform: navigator.platform,
  maxTouchPoints: navigator.maxTouchPoints,
};

function setNavigator(patch: {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
}) {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: patch.userAgent ?? original.userAgent,
  });
  Object.defineProperty(navigator, "platform", {
    configurable: true,
    value: patch.platform ?? original.platform,
  });
  Object.defineProperty(navigator, "maxTouchPoints", {
    configurable: true,
    value: patch.maxTouchPoints ?? original.maxTouchPoints,
  });
}

afterEach(() => {
  setNavigator(original);
});

describe("mobile playback detection", () => {
  it("uses the direct audio path on phones and tablets", () => {
    setNavigator({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    });
    expect(isMobilePlaybackDevice()).toBe(true);

    setNavigator({
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
    });
    expect(isMobilePlaybackDevice()).toBe(true);

    setNavigator({ userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", platform: "iPad" });
    expect(isMobilePlaybackDevice()).toBe(true);
  });

  it("keeps the equalizer graph on desktop browsers", () => {
    setNavigator({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
      platform: "Win32",
      maxTouchPoints: 0,
    });
    expect(isMobilePlaybackDevice()).toBe(false);
  });
});
