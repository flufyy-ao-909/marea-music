import { joinDiscordCommunity, type DiscordJoinResult } from "./discord.functions";

export async function joinDiscord(
  accessToken: string | null | undefined,
): Promise<DiscordJoinResult> {
  if (!accessToken) {
    return { ok: false, status: "invalid_token", message: "No hay sesión de Discord." };
  }
  return joinDiscordCommunity({ data: { accessToken } });
}

export type { DiscordJoinResult };
