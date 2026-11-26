import { describe, expect, it } from "vitest";
import { catalogTransportSchema } from "./transport-schema";

const request = {
  method: "GET",
  path: "/v1/explore/popular?window=7d&limit=20",
  body: null,
  signature: "signed-request",
  timestamp: "1795434600",
  nonce: "0123456789abcdef",
  platform: "linux",
};
const ok = (over: Record<string, unknown>) =>
  catalogTransportSchema.safeParse({ ...request, ...over }).success;

describe("public catalog bridge boundary", () => {
  it("accepts the anonymous chart endpoints", () => {
    expect(ok({})).toBe(true);
    expect(ok({ path: "/v1/explore/popular/albums?window=7d&limit=20" })).toBe(true);
    expect(ok({ path: "/v1/explore/most-saved?type=all&limit=20" })).toBe(true);
  });

  it("rejects account, library, playback and lyrics routes", () => {
    for (const path of [
      "/v1/auth/login",
      "/v1/me",
      "/v1/me/playlists",
      "/v1/me/library/tracks",
      "/v1/tracks/abc/playback",
      "/v1/me/lyrics/search?title=x&artist=y",
    ]) {
      expect(ok({ path, body: path.includes("/login") ? "{}" : null })).toBe(false);
    }
  });

  it("rejects other servers and unlisted operations", () => {
    for (const path of [
      "https://example.com",
      "//example.com",
      "/v1/admin",
      "/v1/explore/../admin",
      "/v1/users/me",
    ]) {
      expect(ok({ path })).toBe(false);
    }
  });

  it("rejects methods the public chart host does not use", () => {
    expect(ok({ method: "POST", path: "/v1/explore/popular", body: "{}" })).toBe(false);
    expect(ok({ method: "POST", path: "/v1/auth/login", body: "{}" })).toBe(false);
  });

  it("only accepts query strings where the host sends them", () => {
    expect(ok({ path: "/v1/explore/popular?window=7d?extra=1" })).toBe(false);
    expect(ok({ path: "/v1/explore/most-saved?type=all&limit=20&x=bad value" })).toBe(false);
  });

  it("rejects arbitrary headers and oversized bodies", () => {
    expect(ok({ headers: { Cookie: "anything" } })).toBe(false);
    expect(ok({ body: "x".repeat(262_145) })).toBe(false);
  });
});
