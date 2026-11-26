import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const lyricsInput = z.object({
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().max(300).default(""),
  durationMs: z
    .number()
    .finite()
    .positive()
    .max(60 * 60 * 1000)
    .optional(),
});

export interface LyricsLookup {
  ok: boolean;
  status: number;
  format?: "lrc" | "plain";
  content?: string;
}

// LRCLIB is a community lyrics index with synced LRC and plain text. The bridge
// keeps provider calls server-side and never sees a user account.
export const lyricsLookup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => lyricsInput.parse(input))
  .handler(async ({ data }): Promise<LyricsLookup> => {
    const params = new URLSearchParams({
      track_name: data.title,
      artist_name: data.artist,
    });
    if (data.durationMs) params.set("duration", String(Math.round(data.durationMs / 1000)));
    try {
      const response = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Marea/1.0 (music player)",
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return { ok: false, status: response.status };
      const body = (await response.json()) as {
        syncedLyrics?: unknown;
        plainLyrics?: unknown;
      };
      const synced = typeof body.syncedLyrics === "string" ? body.syncedLyrics : "";
      const plain = typeof body.plainLyrics === "string" ? body.plainLyrics : "";
      if (synced.trim()) return { ok: true, status: 200, format: "lrc", content: synced };
      if (plain.trim()) return { ok: true, status: 200, format: "plain", content: plain };
      return { ok: false, status: 404 };
    } catch {
      return { ok: false, status: 0 };
    }
  });
