import { createFileRoute } from "@tanstack/react-router";

// The Discord bot asks this endpoint whether a reacting member already linked
// their Discord account to a Marea profile. Only the boolean leaves the Worker.
//
// The bot authenticates with BOT_SHARED_SECRET; the Supabase call uses the
// public key plus the `discord_link_status` security definer RPC, so no private
// database credential is needed here.
const RPC = "/rest/v1/rpc/discord_link_status";

function env(name: string): string {
  // Workers inject secrets into process.env; `import.meta.env` covers `vite dev`.
  const fromProcess = process.env[name]?.trim();
  if (fromProcess) return fromProcess;
  const meta = import.meta.env as Record<string, string | undefined>;
  return (meta[name] ?? "").trim();
}

async function linked(discordId: string): Promise<boolean | null> {
  const url = env("SUPABASE_URL") || env("VITE_SUPABASE_URL");
  const key = env("SUPABASE_PUBLISHABLE_KEY") || env("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return null;

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}${RPC}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_discord_id: discordId }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    const value = (await response.json()) as unknown;
    return value === true;
  } catch {
    return null;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/discord/verify")({
  server: {
    handlers: {
      GET: async ({ request }) => handle(request),
      POST: async ({ request }) => handle(request),
    },
  },
});

async function handle(request: Request): Promise<Response> {
  const secret = env("BOT_SHARED_SECRET");
  if (secret && request.headers.get("x-bot-secret") !== secret) {
    return json({ error: "unauthorized" }, 401);
  }

  const url = new URL(request.url);
  const discordId = (url.searchParams.get("discord_id") ?? "").trim();
  if (!/^[0-9]{5,25}$/.test(discordId)) {
    return json({ error: "invalid_discord_id" }, 400);
  }

  const status = await linked(discordId);
  if (status === null) {
    return json({ linked: false, configured: false }, 503);
  }
  return json({ linked: status, configured: true });
}
