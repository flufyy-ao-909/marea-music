import { createFileRoute } from "@tanstack/react-router";
import { isAllowedAudioUrl, upstreamRange } from "@/lib/player/audio-proxy";

const PASS_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
];
const YOUTUBE_CLIENTS: Record<string, { userAgent: string; origin: string }> = {
  // Streams resolved by a real browser are signed for the web client, and
  // googlevideo turns a mismatched client into a 403.
  WEB: {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    origin: "https://www.youtube.com",
  },
  VISIONOS: {
    userAgent:
      "com.google.visionos.youtube/1.04(RealityDevice17,1; U; CPU visionOS 26_6_0 like Mac OS X; en_US)",
    origin: "https://music.youtube.com",
  },
  ANDROID_VR: {
    userAgent:
      "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    origin: "https://www.youtube.com",
  },
  ANDROID: {
    userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    origin: "https://www.youtube.com",
  },
};

function isGoogleVideo(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "googlevideo.com" || host.endsWith(".googlevideo.com");
  } catch {
    return false;
  }
}

function youtubeHeaders(url: string): Record<string, string> {
  let client = "ANDROID";
  try {
    client = new URL(url).searchParams.get("c") ?? client;
  } catch {
    // Keep the Android headers; the URL was already validated above.
  }
  const profile = YOUTUBE_CLIENTS[client] ?? YOUTUBE_CLIENTS["ANDROID"]!;
  return {
    "user-agent": profile.userAgent,
    referer: `${profile.origin}/`,
    origin: profile.origin,
    accept: "*/*",
  };
}

export const Route = createFileRoute("/api/audio")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(request.url).searchParams.get("u") ?? "";
        if (target.length > 8192 || !isAllowedAudioUrl(target)) {
          return new Response("Not allowed", { status: 400 });
        }
        const range = request.headers.get("range");
        const youtube = isGoogleVideo(target);
        const upstreamRangeHeader = upstreamRange(range, youtube);
        const headers: Record<string, string> = {
          ...(upstreamRangeHeader ? { range: upstreamRangeHeader } : {}),
          ...(youtube ? youtubeHeaders(target) : {}),
        };
        let upstream: Response;
        try {
          upstream = await fetch(target, {
            headers,
            // googlevideo answers with a redirect when the request comes from a
            // different address than the one that resolved the URL (the edge
            // and the player do not always share one). Refusing redirects turned
            // that into a 502 and left the element with no audio at all.
            redirect: "follow",
          });
        } catch {
          return new Response("Upstream unreachable", { status: 502 });
        }
        const responseHeaders = new Headers({
          "Cache-Control": youtube ? "private, max-age=0, no-store" : "private, max-age=3600",
        });
        for (const name of PASS_HEADERS) {
          const value = upstream.headers.get(name);
          if (value) responseHeaders.set(name, value);
        }
        return new Response(upstream.body, {
          status: upstream.status,
          headers: responseHeaders,
        });
      },
    },
  },
});
