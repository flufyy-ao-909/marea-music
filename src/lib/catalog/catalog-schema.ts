import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9:_-]{1,160}$/);

export const catalogSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("search"),
    q: z.string().trim().min(1).max(200),
    type: z.enum(["all", "track", "artist", "album", "playlist"]).default("all"),
  }),
  z.object({ op: z.literal("track"), id }),
  z.object({
    op: z.literal("stream"),
    id,
    codec: z.enum(["opus", "aac"]).optional(),
  }),
  z.object({ op: z.literal("radio"), id, k: z.number().int().min(1).max(50).default(25) }),
  z.object({ op: z.literal("album"), id }),
  z.object({ op: z.literal("artist"), id }),
  z.object({ op: z.literal("playlist"), id }),
  z.object({ op: z.literal("link"), url: z.string().trim().min(5).max(600) }),
  z.object({
    op: z.literal("discovery"),
    artists: z.array(z.string().trim().min(1).max(80)).max(4).default([]),
    genres: z
      .array(z.string().regex(/^\d{1,4}$/))
      .max(6)
      .default([]),
    seeds: z.array(id).max(4).default([]),
    limit: z.number().int().min(1).max(20).default(10),
  }),
]);

export type CatalogRequest = z.input<typeof catalogSchema>;
