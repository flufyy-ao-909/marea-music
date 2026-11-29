import { createFileRoute } from "@tanstack/react-router";

// Discord OAuth handled by the Worker itself. Supabase only exposes a provider
// token on a fresh sign-in, and `linkIdentity` never exposes one, so the bot
// could not add an already signed-in user. Here the Worker receives the
// authorization code, exchanges it for the user's own access token and uses
// `guilds.join` to add them without any invite link.
const API = "https://discord.com/api/v10";
const STATE_COOKIE = "marea_discord_state";

function redirectTo(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function readCookie(header: string | null, name: string): string {
  if (!header) return "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

export const Route = createFileRoute("/api/discord/join")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const redirectUri = `${url.origin}/api/discord/join`;
        const clientId = process.env["DISCORD_CLIENT_ID"]?.trim() ?? "";
        const clientSecret = process.env["DISCORD_CLIENT_SECRET"]?.trim() ?? "";
        const guildId = process.env["DISCORD_GUILD_ID"]?.trim() ?? "";
        const botToken = process.env["DISCORD_BOT_TOKEN"]?.trim() ?? "";

        if (!clientId || !clientSecret || !guildId || !botToken) {
          return redirectTo(`${url.origin}/settings?discord=unconfigured`);
        }

        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const clearState = `${STATE_COOKIE}=; Path=/api/discord; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

        // Step 1: send the user to Discord's consent screen.
        if (!code) {
          const generated = crypto.randomUUID();
          const authorize = new URL("https://discord.com/oauth2/authorize");
          authorize.searchParams.set("client_id", clientId);
          authorize.searchParams.set("response_type", "code");
          authorize.searchParams.set("redirect_uri", redirectUri);
          authorize.searchParams.set("scope", "identify guilds.join");
          authorize.searchParams.set("state", generated);
          authorize.searchParams.set("prompt", "consent");
          return redirectTo(authorize.toString(), [
            `${STATE_COOKIE}=${generated}; Path=/api/discord; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
          ]);
        }

        // Step 2: the code must come back with the state we issued.
        if (!state || readCookie(request.headers.get("cookie"), STATE_COOKIE) !== state) {
          return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
        }

        try {
          const tokenResponse = await fetch(`${API}/oauth2/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              grant_type: "authorization_code",
              code,
              redirect_uri: redirectUri,
            }),
            signal: AbortSignal.timeout(10_000),
          });
          if (!tokenResponse.ok) {
            return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
          }
          const token = (await tokenResponse.json()) as { access_token?: unknown };
          const accessToken = typeof token.access_token === "string" ? token.access_token : "";
          if (!accessToken) {
            return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
          }

          const meResponse = await fetch(`${API}/users/@me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(8_000),
          });
          const me = meResponse.ok
            ? ((await meResponse.json()) as { id?: unknown; username?: unknown })
            : null;
          const userId = typeof me?.id === "string" ? me.id : "";
          const discordName = typeof me?.username === "string" ? me.username : "";
          if (!userId) {
            return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
          }

          const memberUrl = `${API}/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`;
          const botAuth = `Bot ${botToken.replace(/^Bot\s+/i, "")}`;
          const membership = await fetch(memberUrl, {
            headers: { Authorization: botAuth },
            signal: AbortSignal.timeout(8_000),
          });
          const identity = `discord_id=${encodeURIComponent(userId)}&discord_username=${encodeURIComponent(discordName)}`;
          if (membership.ok) {
            return redirectTo(`${url.origin}/settings?discord=already&${identity}`, [clearState]);
          }

          const join = await fetch(memberUrl, {
            method: "PUT",
            headers: { Authorization: botAuth, "Content-Type": "application/json" },
            body: JSON.stringify({ access_token: accessToken }),
            signal: AbortSignal.timeout(10_000),
          });
          if (!join.ok) {
            return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
          }

          const roleId = process.env["DISCORD_MEMBER_ROLE_ID"]?.trim() ?? "";
          if (roleId) {
            await fetch(`${memberUrl}/roles/${encodeURIComponent(roleId)}`, {
              method: "PUT",
              headers: { Authorization: botAuth },
              signal: AbortSignal.timeout(8_000),
            }).catch(() => undefined);
          }

          return redirectTo(`${url.origin}/settings?discord=joined&${identity}`, [clearState]);
        } catch {
          return redirectTo(`${url.origin}/settings?discord=error`, [clearState]);
        }
      },
    },
  },
});
