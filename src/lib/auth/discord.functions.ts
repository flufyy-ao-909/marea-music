import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const discordGuildsInput = z.object({
  token: z.string().min(1).max(4096),
});

// Discord's user endpoint is called server-side so the browser never depends on
// Discord's CORS policy. The token is supplied by Supabase's OAuth session and is
// used only for this read.
export const discordGuildIds = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => discordGuildsInput.parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean; ids: string[] }> => {
    try {
      const response = await fetch("https://discord.com/api/users/@me/guilds", {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${data.token}`,
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return { ok: false, ids: [] };
      const guilds = (await response.json()) as Array<{ id?: unknown }>;
      return {
        ok: true,
        ids: guilds.flatMap((guild) => (typeof guild.id === "string" ? [guild.id] : [])),
      };
    } catch {
      return { ok: false, ids: [] };
    }
  });
