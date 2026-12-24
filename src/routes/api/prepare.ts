import { createFileRoute } from "@tanstack/react-router";
import { toVideoId } from "@/lib/catalog/innertube/innertubeAudio";
import { audioInfo, isStoredAudioFresh } from "@/lib/catalog/audio-store";
import { brokerStream, storedStream, storedStreamFor } from "@/lib/catalog/cloud-ingest";
import { prepareStoredAudio } from "@/lib/catalog/cloud-ingest";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const Route = createFileRoute("/api/prepare")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        const videoId = toVideoId(id);
        if (!videoId || !VIDEO_ID.test(videoId)) {
          return new Response(JSON.stringify({ status: "failed" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            let closed = false;
            const send = (value: unknown) => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
              } catch {
                closed = true;
              }
            };
            const beat = setInterval(() => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode("\n"));
              } catch {
                closed = true;
              }
            }, 5000);
            const finish = () => {
              if (closed) return;
              closed = true;
              clearInterval(beat);
              try {
                controller.close();
              } catch {
                // Already closed.
              }
            };

            void (async () => {
              const started = Date.now();
              const stored = await storedStreamFor(videoId).catch(() => null);
              if (stored) {
                send({ status: "ready", stream: stored });
                finish();
                return;
              }

              // The home fetcher costs no browser time and uploads the audio
              // part by part, so playback can start before its download ends.
              // Browser Run (free plan: 10 minutes a day) only runs when home
              // does not answer.
              const home = brokerStream(videoId).catch(() => null);
              let homeSettled = false;
              void home.then(
                () => {
                  homeSettled = true;
                },
                () => {
                  homeSettled = true;
                },
              );

              let settled: boolean | null = null;
              let browserStarted = false;
              const startBrowser = () => {
                if (browserStarted) return;
                browserStarted = true;
                const task = prepareStoredAudio(videoId);
                void task.then(
                  (ok) => {
                    settled = ok;
                  },
                  () => {
                    settled = false;
                  },
                );
              };

              let sent = false;
              const deadline = started + 240_000;
              for (;;) {
                const info = await audioInfo(videoId).catch(() => null);
                if (info && info.available > 0 && (info.complete || isStoredAudioFresh(info))) {
                  send({
                    status: "ready",
                    stream: storedStream(videoId, info.total, !info.complete),
                  });
                  sent = true;
                  break;
                }
                if (homeSettled && !browserStarted) {
                  const fromHome = await home;
                  if (fromHome) {
                    send({ status: "ready", stream: fromHome });
                    sent = true;
                    break;
                  }
                  startBrowser();
                }
                if (settled === false) break;
                if (settled === true && Date.now() - started > 30_000) break;
                if (Date.now() > deadline) break;
                await sleep(400);
              }

              if (!sent) {
                send({ status: "failed" });
                finish();
                return;
              }

              while (browserStarted && !settled && Date.now() < deadline) {
                await sleep(1000);
              }
              finish();
            })().catch(() => {
              try {
                send({ status: "failed" });
              } catch {
                // Ignore.
              }
              finish();
            });
          },
        });

        return new Response(stream, {
          headers: {
            "content-type": "application/x-ndjson; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
