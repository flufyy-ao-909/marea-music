import { EmbedBuilder } from "discord.js";

const COLORS = {
  join: 0x4d71ff,
  mod: 0xff5d5d,
  suggestion: 0x3ddc97,
  system: 0x8a8f98,
};

/** Recorta texto libre para que quepa en un embed. */
export const truncate = (value, max) => {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/**
 * Escribe en el feed de #📋・audit-logs con las cabeceras estándar
 * `[JOIN]`, `[MOD]` y `[SUGGESTION]`, y avisa al equipo en #🛡️・staff-chat.
 */
export function createAudit(client, config) {
  async function send(channelId, embed) {
    try {
      const channel = await client.channels.fetch(channelId);
      if (!channel?.isTextBased()) {
        console.warn(`[marea-bot] El canal ${channelId} no admite mensajes.`);
        return;
      }
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    } catch (error) {
      console.warn(`[marea-bot] No se pudo escribir en ${channelId}: ${error.message}`);
    }
  }

  function embed({ tag, title, description, fields = [], color = COLORS.system }) {
    const builder = new EmbedBuilder()
      .setTitle(`${tag} ${title}`)
      .setColor(color)
      .setTimestamp()
      .setFooter({ text: "Marea Music" });

    if (description) builder.setDescription(description);
    if (fields.length) builder.addFields(fields.slice(0, 25));
    return builder;
  }

  return {
    join: (payload) => send(config.channels.auditLog, embed({ tag: "[JOIN]", color: COLORS.join, ...payload })),
    mod: (payload) => send(config.channels.auditLog, embed({ tag: "[MOD]", color: COLORS.mod, ...payload })),
    suggestion: (payload) =>
      send(config.channels.auditLog, embed({ tag: "[SUGGESTION]", color: COLORS.suggestion, ...payload })),
    system: (title, description) => send(config.channels.auditLog, embed({ tag: "[SYSTEM]", title, description })),

    /** Aviso con mención al rol Moderador; solo para lo que requiere ojos humanos. */
    async staffAlert(description, fields = []) {
      try {
        const channel = await client.channels.fetch(config.channels.staff);
        if (!channel?.isTextBased()) return;
        await channel.send({
          content: `<@&${config.roles.moderator}>`,
          embeds: [embed({ tag: "[MOD]", title: "Requiere revisión", description, fields, color: COLORS.mod })],
          allowedMentions: { roles: [config.roles.moderator] },
        });
      } catch (error) {
        console.warn(`[marea-bot] No se pudo avisar al staff: ${error.message}`);
      }
    },
  };
}
