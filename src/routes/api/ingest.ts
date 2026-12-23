import { createFileRoute } from "@tanstack/react-router";
import {
  audioStorageAvailable,
  STORED_AUDIO_TYPE,
  writeStoredAudio,
  writeAudioPart,
} from "@/lib/catalog/audio-store";

// Receives the AAC audio the Cloudflare browser downloaded (see
// src/lib/catalog/browser-stream.ts) and stores it for playback. The request
// comes from the youtube.com page the browser opened, so CORS is answered for
// that origin only, and a shared token gates the write.
const ORIGIN = "https://www.youtube.com";
const MAX_BYTES = 20 * 1024 * 1024;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const CORS = {
  "access-control-allow-origin": ORIGIN,
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-marea-token",
  "access-control-max-age": "600",
};

function secret(): string {
  return (process.env["MAREA_INGEST_TOKEN"] ?? "").trim();
}

function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS },
  });
}

export const Route = createFileRoute("/api/ingest")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const expected = secret();
        if (!expected || !sameSecret(expected, request.headers.get("x-marea-token") ?? "")) {
          return reply({ error: "unauthorized" }, 401);
        }
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!VIDEO_ID.test(id)) return reply({ error: "bad_id" }, 400);
        const declared = Number(request.headers.get("content-length") ?? "0");
        if (Number.isFinite(declared) && declared > MAX_BYTES) {
          return reply({ error: "too_large" }, 413);
        }
        if (!(await audioStorageAvailable())) return reply({ error: "not_configured" }, 503);
        let bytes: ArrayBuffer;
        try {
          bytes = await request.arrayBuffer();
        } catch {
          return reply({ error: "body" }, 400);
        }
        if (!bytes.byteLength) return reply({ error: "empty" }, 400);
        if (bytes.byteLength > MAX_BYTES) return reply({ error: "too_large" }, 413);

        const partRaw = new URL(request.url).searchParams.get("part");
        if (partRaw !== null) {
          const part = Number(partRaw);
          const total = Number(new URL(request.url).searchParams.get("total") ?? "0");
          if (!Number.isInteger(part) || part < 0 || part > 200) {
            return reply({ error: "bad_part" }, 400);
          }
          if (!Number.isFinite(total) || total < 0 || total > MAX_BYTES) {
            return reply({ error: "bad_total" }, 400);
          }
          try {
            const result = await writeAudioPart(id, part, total, bytes);
            console.log(
              "[marea] ingest part",
              id,
              part,
              bytes.byteLength,
              `${result.received}/${result.total}`,
            );
            return reply(
              {
                ok: true,
                bytes: bytes.byteLength,
                received: result.received,
                total: result.total,
                complete: result.complete,
              },
              200,
            );
          } catch (error) {
            console.error(
              "[marea] ingest part store",
              error instanceof Error ? error.message : String(error),
            );
            return reply({ error: "store" }, 500);
          }
        }

        try {
          await writeStoredAudio(id, bytes);
        } catch (error) {
          console.error(
            "[marea] ingest store",
            error instanceof Error ? error.message : String(error),
          );
          return reply({ error: "store" }, 500);
        }
        console.log("[marea] ingest", id, bytes.byteLength);
        return reply({ ok: true, bytes: bytes.byteLength, type: STORED_AUDIO_TYPE }, 200);
      },
    },
  },
});
