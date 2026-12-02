import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { catalogSchema } from "./catalog-schema";
import { innertubeCatalog } from "./innertube/innertubeCatalog";
import { browserBinding, browserIntegrity } from "./browser-stream";
import { InnertubeError } from "./innertube/innertubeClient";
import {
  resolveDirectAudioStream,
  toVideoId,
  YouTubeAudioError,
  type ResolvedAudioStream,
} from "./innertube/innertubeAudio";
import { MusicLinkError, resolveMusicLink } from "./links";
import { discoveryTracks } from "./discovery";

// A resolver on a home connection (see resolver/) is the only way to reach
// licensed music: YouTube bot-checks the Worker's address. Its token and signed
// URLs belong to that machine, so the client plays its URL straight instead of
// asking the Worker for one.
function resolverStream(id: string, codec?: "opus" | "aac"): ResolvedAudioStream | null {
  const base = (process.env["MAREA_RESOLVER_URL"] ?? "").trim().replace(/\/+$/, "");
  const videoId = toVideoId(id);
  if (!base || !videoId) return null;
  const params = new URLSearchParams({ videoId, codec: codec ?? "opus" });
  const token = (process.env["MAREA_RESOLVER_TOKEN"] ?? "").trim();
  if (token) params.set("token", token);
  const aac = codec === "aac";
  return {
    url: `${base}/stream?${params.toString()}`,
    mimeType: aac ? "audio/mp4" : "audio/webm",
    codec: aac ? "aac" : "opus",
    bitrate: 128_000,
    itag: aac ? 140 : 251,
    expiresAt: null,
  };
}

// The browser is the only thing that gets past the bot check on a network where
// YouTube rejects the Worker's own requests. It is used for its attestation, not
// for its URLs (those are bound to the browser's address): the token comes back
// here and the request that follows is the Worker's own.
async function resolveStream(id: string, codec?: "opus" | "aac"): Promise<ResolvedAudioStream> {
  // Off unless asked for: a browser visit costs Browser Run minutes and only
  // helps where a token can be minted, so it stays behind an explicit switch.
  const enabled = (process.env["MAREA_BROWSER_RESOLVER"] ?? "").trim() === "1";
  const binding = enabled ? await browserBinding() : null;
  const videoId = toVideoId(id);
  if (binding && videoId) {
    try {
      const integrity = await browserIntegrity(binding, videoId, AbortSignal.timeout(40_000));
      return await resolveDirectAudioStream(id, AbortSignal.timeout(20_000), codec, integrity);
    } catch (error) {
      console.error("[marea] browser token", error instanceof Error ? error.message : error);
    }
  }
  return resolveDirectAudioStream(id, AbortSignal.timeout(20_000), codec);
}

// Public music catalog (search, tracks, albums, artists, playlists, radio), read
// from YouTube Music. Holds no user data.
export const catalogCall = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => catalogSchema.parse(input))
  .handler(
    async ({ data }): Promise<{ ok: true; json: string } | { ok: false; status: number }> => {
      setResponseHeader("Cache-Control", "no-store");
      try {
        let result: unknown;
        switch (data.op) {
          case "search":
            result = { items: await innertubeCatalog.search(data.q, data.type) };
            break;
          case "track":
            result = await innertubeCatalog.getTrack(data.id);
            break;
          case "stream":
            result =
              resolverStream(data.id, data.codec) ?? (await resolveStream(data.id, data.codec));
            break;
          case "radio":
            result = await innertubeCatalog.getRadio(data.id, { k: data.k });
            break;
          case "album":
            result = await innertubeCatalog.getAlbum(data.id);
            break;
          case "artist":
            result = await innertubeCatalog.getArtist(data.id);
            break;
          case "playlist":
            result = await innertubeCatalog.getPlaylist(data.id);
            break;
          case "link":
            result = await resolveMusicLink(data.url, AbortSignal.timeout(10_000));
            break;
          case "discovery":
            result = await discoveryTracks({
              artists: data.artists,
              genres: data.genres,
              seeds: data.seeds,
              limit: data.limit,
              signal: AbortSignal.timeout(20_000),
            });
            break;
        }
        return { ok: true, json: JSON.stringify(result) };
      } catch (error) {
        // The response only carries a status, so the reason has to be logged or
        // a failing resolver is impossible to diagnose from production.
        console.error("[marea] catalog", data.op, error instanceof Error ? error.message : error);
        return {
          ok: false,
          status:
            error instanceof InnertubeError
              ? error.status
              : error instanceof YouTubeAudioError
                ? 502
                : error instanceof MusicLinkError
                  ? error.code === "unreachable"
                    ? 502
                    : 422
                  : 500,
        };
      }
    },
  );
