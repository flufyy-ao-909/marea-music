import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { catalogSchema } from "./catalog-schema";
import { innertubeCatalog } from "./innertube/innertubeCatalog";
import { InnertubeError } from "./innertube/innertubeClient";
import { resolveDirectAudioStream, YouTubeAudioError } from "./innertube/innertubeAudio";
import { MusicLinkError, resolveMusicLink } from "./links";
import { discoveryTracks } from "./discovery";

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
            result = await resolveDirectAudioStream(
              data.id,
              AbortSignal.timeout(20_000),
              data.codec,
            );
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
