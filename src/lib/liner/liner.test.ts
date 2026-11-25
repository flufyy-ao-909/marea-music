import { describe, expect, it } from "vitest";
import { signRequest } from "./signer";
import { leadingZeroBits } from "./pow";

describe("Liner request signer", () => {
  it("adds signature, timestamp and nonce headers", async () => {
    const h = await signRequest("POST", "/v1/auth/login?x=1", "{}");
    expect(h["x-liner-signature"]?.length).toBeGreaterThan(10);
    expect(h["x-liner-nonce"]).toMatch(/^[0-9a-f]{16}$/);
    expect(Number(h["x-liner-timestamp"])).toBeGreaterThan(1_700_000_000);
  });
});

describe("proof of work", () => {
  it("counts leading zero bits", () => {
    expect(leadingZeroBits(new Uint8Array([0, 0x10]))).toBe(11);
    expect(leadingZeroBits(new Uint8Array([0xff]))).toBe(0);
  });
});
