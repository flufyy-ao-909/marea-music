import { createFileRoute } from "@tanstack/react-router";
import { resolveRequestLocale } from "@/lib/i18n/detect";

// Picks the interface language from the visitor's IP country. Cloudflare sets
// `cf-ipcountry` on every Worker request; Accept-Language is the fallback.
export const Route = createFileRoute("/api/locale")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const country =
          request.headers.get("cf-ipcountry") ??
          request.headers.get("x-vercel-ip-country") ??
          request.headers.get("x-country-code") ??
          "";
        const locale = resolveRequestLocale(country, request.headers.get("accept-language"));
        return new Response(JSON.stringify({ locale, country: country.toUpperCase() }), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "private, max-age=600",
          },
        });
      },
    },
  },
});
