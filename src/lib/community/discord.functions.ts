import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const discordInput = z.object({
  accessToken: z.string().min(1).max(4096),
});

export type DiscordJoinStatus =
  "joined" | "already_member" | "not_configured" | "invalid_token" | "error";

export interface DiscordJoinResult {
  ok: boolean;
  status: DiscordJoinStatus;
  message?: string;
}

const API = "https://discord.com/api/v10";

function botAuthorization(): string {
  const token = process.env["DISCORD_BOT_TOKEN"]?.trim() ?? "";
  return token.startsWith("Bot ") ? token : `Bot ${token}`;
}

async function json(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body = (await response.json()) as unknown;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// The browser sends the Discord access token obtained by Supabase. The bot
// verifies the token against Discord's user endpoint before touching the guild;
// the token and bot credentials never leave the Worker.
export const joinDiscordCommunity = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => discordInput.parse(input))
  .handler(async ({ data }): Promise<DiscordJoinResult> => {
    const guildId = process.env["DISCORD_GUILD_ID"]?.trim() ?? "";
    const roleId = process.env["DISCORD_MEMBER_ROLE_ID"]?.trim() ?? "";
    const botToken = process.env["DISCORD_BOT_TOKEN"]?.trim() ?? "";
    if (!guildId || !botToken) {
      return {
        ok: false,
        status: "not_configured",
        message: "El bot de Discord todavía no está configurado.",
      };
    }

    try {
      const meResponse = await fetch(`${API}/users/@me`, {
        headers: { Authorization: `Bearer ${data.accessToken}` },
        signal: AbortSignal.timeout(8_000),
      });
      if (!meResponse.ok) {
        return {
          ok: false,
          status: "invalid_token",
          message: "Discord no ha validado la sesión. Vuelve a iniciar sesión.",
        };
      }
      const me = (await json(meResponse)) as { id?: unknown } | null;
      const userId = typeof me?.id === "string" ? me.id : "";
      if (!userId) {
        return { ok: false, status: "invalid_token", message: "No se pudo identificar la cuenta." };
      }

      const memberUrl = `${API}/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`;
      const memberResponse = await fetch(memberUrl, {
        headers: { Authorization: botAuthorization() },
        signal: AbortSignal.timeout(8_000),
      });
      if (memberResponse.ok) {
        return { ok: true, status: "already_member" };
      }
      if (memberResponse.status !== 404) {
        return {
          ok: false,
          status: "error",
          message: "El bot no puede consultar el servidor. Revisa sus permisos.",
        };
      }

      // PUT /guilds/{guild}/members/{user} with the user's OAuth token is the
      // official way for a bot with `guilds.join` to add a user without an
      // invite. The OAuth scope `guilds.join` must be granted in Supabase.
      const joinResponse = await fetch(memberUrl, {
        method: "PUT",
        headers: {
          Authorization: botAuthorization(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ access_token: data.accessToken }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!joinResponse.ok) {
        return {
          ok: false,
          status: "error",
          message:
            joinResponse.status === 403
              ? "El bot no tiene permiso para añadir miembros. Activa guilds.join."
              : "Discord no ha podido añadirte al servidor.",
        };
      }

      if (roleId) {
        await fetch(`${memberUrl}/roles/${encodeURIComponent(roleId)}`, {
          method: "PUT",
          headers: { Authorization: botAuthorization() },
          signal: AbortSignal.timeout(8_000),
        }).catch(() => undefined);
      }

      return { ok: true, status: "joined" };
    } catch {
      return {
        ok: false,
        status: "error",
        message: "No se pudo contactar con Discord. Inténtalo de nuevo.",
      };
    }
  });
