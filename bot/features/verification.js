import { Events } from "discord.js";

const EMOJI = "✅";

/**
 * Verificación: la reacción ✅ del mensaje de #✅・verify da el rol `Verified`,
 * que es el que abre el resto del servidor. Sin ese rol solo se ven
 * `#✅・verify`, `#📜・rules` y `#🍯・spam-trap`.
 */
export function registerVerification(client, config, audit) {
  async function seedReaction() {
    if (!config.verifyMessageId) return;
    try {
      const channel = await client.channels.fetch(config.verifyChannelId);
      if (!channel?.isTextBased()) return;
      const message = await channel.messages.fetch(config.verifyMessageId);
      const has = message.reactions.cache.some((reaction) => reaction.emoji.name === EMOJI);
      if (!has) await message.react(EMOJI);
    } catch (error) {
      console.warn(`[marea-bot] No se pudo preparar la verificación: ${error.message}`);
    }
  }

  client.once(Events.ClientReady, () => {
    void seedReaction();
  });

  client.on(Events.MessageReactionAdd, async (reaction, user) => {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => null);
    if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
    if (reaction.message.id !== config.verifyMessageId) return;
    if (reaction.emoji.name !== EMOJI) return;

    const member = await reaction.message.guild?.members.fetch(user.id).catch(() => null);
    if (!member) return;
    if (member.roles.cache.has(config.verifyRoleId)) return;

    try {
      await member.roles.add(config.verifyRoleId, "Marea: verified");
      await audit.system("Member verified", `${member} (\`${member.id}\`) unlocked the server.`);
      await member
        .send("**Verified.** Every channel is open now — say hi in the general channel.")
        .catch(() => {});
    } catch (error) {
      console.warn(`[marea-bot] No se pudo verificar a ${user.id}: ${error.message}`);
      await audit.system(
        "Verification failed",
        `${member} (\`${member.id}\`) reacted ✅ but the role could not be assigned: ${error.message}`,
      );
    }
  });
}
