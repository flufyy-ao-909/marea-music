import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { resolveSpotifyList, type ImportedListTrack } from "./spotify-list";

const spotifyInput = z.object({
  url: z.string().trim().min(10).max(500),
});

export type ImportListResult =
  { ok: true; title: string; tracks: ImportedListTrack[] } | { ok: false; message: string };

// Turns a Spotify list link into the song names Marea will match against the
// catalog. Runs on the server so the browser never talks to Spotify directly.
export const importSpotifyPlaylist = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => spotifyInput.parse(value))
  .handler(async ({ data }): Promise<ImportListResult> => {
    try {
      const list = await resolveSpotifyList(data.url);
      return { ok: true, title: list.title, tracks: list.tracks };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "No se pudo leer esa lista de Spotify. Inténtalo de nuevo.",
      };
    }
  });
