import { describe, expect, it } from "vitest";
import { signRequest } from "./signer";

describe("public catalog request signer", () => {
  it("adds signature, timestamp and nonce headers", async () => {
    const h = await signRequest("GET", "/v1/explore/popular?window=7d&limit=20", null);
    expect(h["x-liner-signature"]?.length).toBeGreaterThan(10);
    expect(h["x-liner-nonce"]).toMatch(/^[0-9a-f]{16}$/);
    expect(Number(h["x-liner-timestamp"])).toBeGreaterThan(1_700_000_000);
  });
});
