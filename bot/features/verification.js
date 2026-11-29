import { Events } from "discord.js";

const EMOJI = "✅";
const PAGE_SIZE = 100;

/**
 * Verificación: la reacción ✅ del mensaje de #✅・verify da el rol `Verified`,
 * pero solo si la cuenta de Discord está vinculada a un perfil de Marea.
 *
 * Si alguien reacciona sin vincular, el bot le manda el enlace de autorización
 * (el OAuth que añade la cuenta al servidor) y le quita la reacción para que
 * pueda volver a reaccionar después de vincular.
 */
export function registerVerification(client, config, audit) {
  const appUrl = (config.appUrl ?? "").replace(/\/+$/, "");
  const authorizeUrl = appUrl ? `${appUrl}/api/discord/join` : "";

  /**
   * "linked" cuando Marea conoce esa cuenta de Discord, "not_linked" cuando no,
   * "unknown" cuando el endpoint todavía no responde (así una caída de Marea no
   * deja el servidor cerrado).
   */
  async function linkStatus(discordId) {
    if (!appUrl) return "unknown";
    try {
      const url = new URL("/api/discord/verify", appUrl);
      url.searchParams.set("discord_id", discordId);
      const response = await fetch(url, {
        headers: config.sharedSecret ? { "x-bot-secret": config.sharedSecret } : {},
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 503) return "unknown";
      if (!response.ok) return "unknown";
      const data = await response.json().catch(() => null);
      if (data?.linked === true) return "linked";
      if (data?.linked === false) return "not_linked";
      return "unknown";
    } catch {
      return "unknown";
    }
  }

  async function grant(member) {
    if (member.roles.cache.has(config.verifyRoleId)) return false;

    try {
      await member.roles.add(config.verifyRoleId, "Marea: verified");
      await audit.system("Member verified", `${member} (\`${member.id}\`) unlocked the server.`);
      await member
        .send("**Verified.** Every channel is open now — say hi in the general channel.")
        .catch(() => {});
      return true;
    } catch (error) {
      console.warn(`[marea-bot] No se pudo verificar a ${member.id}: ${error.message}`);
      await audit.system(
        "Verification failed",
        `${member} (\`${member.id}\`) reacted ✅ but the role could not be assigned: ${error.message}`,
      );
      return false;
    }
  }

  async function promptLink(member, channel) {
    const lines = [
      "**Un paso más para verificarte.**",
      "Marea pide que vincules tu cuenta de Discord: así el rol solo lo recibe gente real.",
      authorizeUrl
        ? `Abre este enlace y autoriza: ${authorizeUrl}`
        : "Abre Marea → Ajustes → Verificar con Discord.",
      "Después vuelve a reaccionar ✅ en el canal de verificación.",
    ];
    const sent = await member
      .send(lines.join("\n"))
      .then(() => true)
      .catch(() => false);

    if (!sent && channel?.isTextBased?.()) {
      await channel
        .send(
          `${member}, vincula tu Discord para verificarte: ${authorizeUrl || "Marea → Ajustes"}`,
        )
        .then((message) => setTimeout(() => message.delete().catch(() => {}), 60_000))
        .catch(() => {});
    }

    await audit.system(
      "Verification pending",
      `${member} (\`${member.id}\`) reacted ✅ without a linked Marea account.`,
    );
  }

  /**
   * Pone la reacción ✅ si falta y reparte el rol a quien ya había reaccionado
   * mientras el bot estaba apagado. Discord no reenvía esos eventos al conectar.
   */
  async function prepareAndCatchUp() {
    if (!config.verifyMessageId) return;

    try {
      const channel = await client.channels.fetch(config.verifyChannelId);
      if (!channel?.isTextBased()) return;
      const message = await channel.messages.fetch(config.verifyMessageId);
      const guild = message.guild;
      if (!guild) return;

      const reaction =
        message.reactions.cache.find((item) => item.emoji.name === EMOJI) ??
        (await message.react(EMOJI));

      let after;
      let seen = 0;
      let granted = 0;
      let pending = 0;
      for (;;) {
        const users = await reaction.users.fetch({
          limit: PAGE_SIZE,
          ...(after ? { after } : {}),
        });
        if (!users.size) break;

        for (const user of users.values()) {
          after = user.id;
          if (user.bot) continue;
          seen += 1;

          const member = await guild.members.fetch(user.id).catch(() => null);
          if (!member) continue;
          const status = await linkStatus(user.id);
          if (status === "not_linked") {
            pending += 1;
            continue;
          }
          if (await grant(member)) granted += 1;
        }

        if (users.size < PAGE_SIZE) break;
      }

      console.log(
        `[marea-bot] Verificación lista: ${seen} reacción(es), ${granted} rol(es) recuperado(s), ${pending} sin vincular.`,
      );
    } catch (error) {
      console.warn(`[marea-bot] No se pudo preparar la verificación: ${error.message}`);
    }
  }

  client.once(Events.ClientReady, () => {
    void prepareAndCatchUp();
  });

  client.on(Events.MessageReactionAdd, async (reaction, user) => {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => null);
    if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
    if (reaction.message.id !== config.verifyMessageId) return;
    if (reaction.emoji.name !== EMOJI) return;

    const member = await reaction.message.guild?.members.fetch(user.id).catch(() => null);
    if (!member) return;

    const status = await linkStatus(user.id);
    if (status === "not_linked") {
      await promptLink(member, reaction.message.channel);
      // Quitamos la reacción para que pueda volver a reaccionar tras vincular.
      await reaction.users.remove(user.id).catch(() => {});
      return;
    }

    await grant(member);
  });
}
