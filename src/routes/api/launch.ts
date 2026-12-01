import { createFileRoute } from "@tanstack/react-router";

// The Discord bot keeps a public counter of the founder slots left. It reads
// them here instead of talking to the database, so no private credential ever
// leaves the Worker: the RPC is public and only the bot's shared secret gates it.
const RPC = "/rest/v1/rpc/launch_stats";
const FOUNDER_TOTAL = 100;

interface LaunchStats {
  members?: number;
  verified?: number;
  invites?: number;
  founder_slots?: number;
}

function env(name: string): string {
  // Workers inject secrets into process.env; `import.meta.env` covers `vite dev`.
  const fromProcess = process.env[name]?.trim();
  if (fromProcess) return fromProcess;
  const meta = import.meta.env as Record<string, string | undefined>;
  return (meta[name] ?? "").trim();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/launch")({
  server: {
    handlers: {
      GET: async ({ request }) => handle(request),
    },
  },
});

async function handle(request: Request): Promise<Response> {
  const secret = env("BOT_SHARED_SECRET");
  if (secret && request.headers.get("x-bot-secret") !== secret) {
    return json({ error: "unauthorized" }, 401);
  }

  const url = env("SUPABASE_URL") || env("VITE_SUPABASE_URL");
  const key = env("SUPABASE_PUBLISHABLE_KEY") || env("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return json({ error: "not_configured" }, 503);

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}${RPC}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return json({ error: "upstream", status: response.status }, 502);

    const stats = (await response.json().catch(() => null)) as LaunchStats | null;
    if (!stats) return json({ error: "invalid_response" }, 502);

    const number = (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) ? value : 0;
    const left = Math.max(0, Math.min(FOUNDER_TOTAL, number(stats.founder_slots)));

    return json({
      members: number(stats.members),
      verified: number(stats.verified),
      invites: number(stats.invites),
      founder_total: FOUNDER_TOTAL,
      founders_left: left,
      founders_claimed: FOUNDER_TOTAL - left,
      at: new Date().toISOString(),
    });
  } catch {
    return json({ error: "unreachable" }, 502);
  }
}
