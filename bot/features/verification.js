import { Events } from "discord.js";

const EMOJI = "✅";
const PAGE_SIZE = 100;

/**
 * Verificación: la reacción ✅ del mensaje de #✅・verify da el rol `Verified`,
 * que es el que abre el resto del servidor. Sin ese rol solo se ven
 * `#✅・verify`, `#📜・rules` y `#🍯・spam-trap`.
 */
export function registerVerification(client, config, audit) {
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
          if (member && (await grant(member))) granted += 1;
        }

        if (users.size < PAGE_SIZE) break;
      }

      console.log(
        `[marea-bot] Verificación lista: ${seen} reacción(es), ${granted} rol(es) recuperado(s).`,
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

    await grant(member);
  });
}
