import { describe, expect, it } from "vitest";
import { linerTransportSchema } from "./transport-schema";

const request = {
  method: "POST",
  path: "/v1/auth/challenge",
  body: '{"purpose":"login"}',
  signature: "signed-request",
  timestamp: "1795434600",
  nonce: "0123456789abcdef",
  platform: "linux",
};
const ok = (over: Record<string, unknown>) => linerTransportSchema.safeParse({ ...request, ...over }).success;

describe("Liner desktop bridge boundary", () => {
  it("accepts the official login challenge", () => {
    expect(ok({})).toBe(true);
  });
  it("accepts registration and the username availability check", () => {
    expect(ok({ path: "/v1/auth/register", body: '{"email":"a@b.co"}' })).toBe(true);
    expect(ok({ method: "GET", path: "/v1/auth/username-available?username=someone", body: null })).toBe(true);
  });
  it("rejects other servers and unlisted Liner operations", () => {
    for (const path of ["https://example.com", "//example.com", "/v1/admin", "/v1/me/../admin", "/v1/users/me"]) {
      expect(ok({ path, token: "t" })).toBe(false);
    }
  });
  it("rejects a method the desktop client never uses on that path", () => {
    expect(ok({ method: "DELETE", path: "/v1/me", body: null, token: "t" })).toBe(false);
  });
  it("requires each caller's Liner token for account data", () => {
    expect(ok({ method: "GET", path: "/v1/me", body: null })).toBe(false);
    expect(ok({ method: "GET", path: "/v1/me", body: null, token: "user-token" })).toBe(true);
    expect(ok({ method: "GET", path: "/v1/me/recommendations/daily-mixes", body: null })).toBe(false);
    expect(ok({ method: "POST", path: "/v1/tracks/dQw4w9WgXcQ/playback", body: "{}" })).toBe(false);
  });
  it("allows the music features the desktop app uses", () => {
    const t = { token: "user-token" };
    expect(ok({ ...t, method: "GET", path: "/v1/me/recommendations/daily-mixes", body: null })).toBe(true);
    expect(ok({ ...t, method: "POST", path: "/v1/tracks/dQw4w9WgXcQ/playback", body: "{}" })).toBe(true);
    expect(ok({ ...t, method: "PUT", path: "/v1/me/library/tracks/dQw4w9WgXcQ", body: "{}" })).toBe(true);
    expect(ok({ ...t, method: "PUT", path: "/v1/me/library/artists/UCiY3z8HAGD6BlSNKVn2kSvQ", body: null })).toBe(true);
    expect(ok({ ...t, method: "POST", path: "/v1/me/playlists/pl_1/tracks/abc", body: "{}" })).toBe(true);
    expect(ok({ method: "GET", path: "/v1/explore/popular?window=7d&limit=20", body: null })).toBe(true);
  });
  it("only accepts query strings where the desktop client sends them", () => {
    expect(ok({ method: "GET", path: "/v1/me?x=1", body: null, token: "t" })).toBe(false);
    expect(ok({ method: "GET", path: "/v1/me/history?limit=20?x", body: null, token: "t" })).toBe(false);
  });
  it("requires logout to carry the caller's own token", () => {
    expect(ok({ path: "/v1/auth/logout" })).toBe(false);
  });
  it("rejects arbitrary headers and oversized bodies", () => {
    expect(ok({ headers: { Cookie: "anything" } })).toBe(false);
    expect(ok({ body: "x".repeat(262_145) })).toBe(false);
  });
});
