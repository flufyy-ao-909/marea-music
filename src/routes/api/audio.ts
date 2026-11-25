import { createFileRoute } from "@tanstack/react-router";
import { isAllowedAudioUrl } from "@/lib/liner/audio-proxy";

const PASS_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];

export const Route = createFileRoute("/api/audio")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(request.url).searchParams.get("u") ?? "";
        if (target.length > 4096 || !isAllowedAudioUrl(target)) {
          return new Response("Not allowed", { status: 400 });
        }
        const range = request.headers.get("range");
        let upstream: Response;
        try {
          upstream = await fetch(target, {
            headers: range && /^bytes=\d*-\d*$/.test(range) ? { range } : {},
            redirect: "error",
          });
        } catch {
          return new Response("Upstream unreachable", { status: 502 });
        }
        const headers = new Headers({ "Cache-Control": "private, max-age=3600" });
        for (const name of PASS_HEADERS) {
          const value = upstream.headers.get(name);
          if (value) headers.set(name, value);
        }
        return new Response(upstream.body, { status: upstream.status, headers });
      },
    },
  },
});
