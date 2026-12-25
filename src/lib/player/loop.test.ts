import { describe, expect, it } from "vitest";
import { isLoopWrap } from "./loop";

describe("mobile loop wrap", () => {
  it("detects the jump from the end of a track back to the start", () => {
    expect(isLoopWrap(299.2, 0.1, 300)).toBe(true);
    expect(isLoopWrap(120, 0, 300)).toBe(true);
  });

  it("detects a late event that already reports a later second", () => {
    expect(isLoopWrap(299.2, 2.4, 300)).toBe(true);
    expect(isLoopWrap(120, 3.1, 300)).toBe(true);
  });

  it("ignores manual seeks and ordinary seeks", () => {
    expect(isLoopWrap(299.2, 0.1, 300, true)).toBe(false);
    expect(isLoopWrap(2.5, 1.2, 300)).toBe(false);
  });

  it("ignores tracks too short for a meaningful wrap", () => {
    expect(isLoopWrap(2, 0, 2)).toBe(false);
    expect(isLoopWrap(1.8, 0.1, 1.9)).toBe(false);
  });
});
