import { Events } from "discord.js";
import { SELF_ROLES } from "../config.js";

const emojiOf = (reaction) => reaction.emoji.name;

function roleFor(emoji) {
  return SELF_ROLES.find((entry) => entry.emoji === emoji);
}

/**
 * Self-roles: reacciones del mensaje fijado en #🎭・self-roles que dan y
 * quitan los roles de notificaciones (beta, anuncios, recomendaciones).
 */
export function registerSelfRoles(client, config) {
  async function seedReactions() {
    try {
      const channel = await client.channels.fetch(config.channels.selfRoles);
      if (!channel?.isTextBased()) return;
      const message = await channel.messages.fetch(config.selfRolesMessageId);
      for (const entry of SELF_ROLES) {
        const has = message.reactions.cache.some((reaction) => emojiOf(reaction) === entry.emoji);
        if (!has) await message.react(entry.emoji);
      }
    } catch (error) {
      console.warn(`[marea-bot] No se pudieron preparar los self-roles: ${error.message}`);
    }
  }

  client.once(Events.ClientReady, () => {
    void seedReactions();
  });

  client.on(Events.MessageReactionAdd, async (reaction, user) => {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => null);
    if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
    if (reaction.message.id !== config.selfRolesMessageId) return;

    const entry = roleFor(emojiOf(reaction));
    if (!entry) return;

    const guild = reaction.message.guild;
    const member = await guild?.members.fetch(user.id).catch(() => null);
    if (!member) return;

    await member.roles.add(entry.roleId, `Marea: self-role ${entry.label}`).catch((error) => {
      console.warn(`[marea-bot] No se pudo dar ${entry.label} a ${user.id}: ${error.message}`);
    });
  });

  client.on(Events.MessageReactionRemove, async (reaction, user) => {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => null);
    if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
    if (reaction.message.id !== config.selfRolesMessageId) return;

    const entry = roleFor(emojiOf(reaction));
    if (!entry) return;

    const guild = reaction.message.guild;
    const member = await guild?.members.fetch(user.id).catch(() => null);
    if (!member) return;

    await member.roles.remove(entry.roleId, `Marea: self-role ${entry.label}`).catch((error) => {
      console.warn(`[marea-bot] No se pudo quitar ${entry.label} a ${user.id}: ${error.message}`);
    });
  });
}
