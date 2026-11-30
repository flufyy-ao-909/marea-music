import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { LyricsSync } from "./chain";
import { lookupLyrics } from "./providers";

const lyricsInput = z.object({
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().max(300).default(""),
  album: z.string().trim().max(300).default(""),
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
  provider?: "lrcmux" | "lrclib" | "lyrics.ovh";
  sync?: LyricsSync;
  format?: "lrc" | "plain";
  content?: string;
}

// Every provider call stays server-side: no account, no token and no CORS
// puzzle in the browser.
export const lyricsLookup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => lyricsInput.parse(input))
  .handler(async ({ data }): Promise<LyricsLookup> => {
    const result = await lookupLyrics(data);
    if (!result) return { ok: false, status: 404 };
    return { ok: true, status: 200, ...result };
  });
