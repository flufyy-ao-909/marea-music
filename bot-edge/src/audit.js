const COLORS = {
  join: 0x4d71ff,
  mod: 0xff5d5d,
  suggestion: 0x3ddc97,
  system: 0x8a8f98,
};

/** Recorta texto libre para que quepa en un embed. */
export const truncate = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

export function createAudit(rest, config) {
  async function send(channelId, embed) {
    try {
      await rest.sendMessage(channelId, { embeds: [embed], allowed_mentions: { parse: [] } });
    } catch (error) {
      console.warn(`[marea-bot] No se pudo escribir en ${channelId}: ${error.message}`);
    }
  }

  function embed({ tag, title, description, fields = [], color = COLORS.system }) {
    return {
      title: `${tag} ${title}`.slice(0, 256),
      ...(description ? { description: String(description).slice(0, 4000) } : {}),
      color,
      timestamp: new Date().toISOString(),
      footer: { text: "Marea Music" },
      ...(fields.length ? { fields: fields.slice(0, 25) } : {}),
    };
  }

  return {
    join: (payload) => send(config.channels.auditLog, embed({ tag: "[JOIN]", color: COLORS.join, ...payload })),
    mod: (payload) => send(config.channels.auditLog, embed({ tag: "[MOD]", color: COLORS.mod, ...payload })),
    suggestion: (payload) =>
      send(config.channels.auditLog, embed({ tag: "[SUGGESTION]", color: COLORS.suggestion, ...payload })),
    system: (title, description) => send(config.channels.auditLog, embed({ tag: "[SYSTEM]", title, description })),

    async staffAlert(description, fields = []) {
      try {
        await rest.sendMessage(config.channels.staff, {
          content: `<@&${config.roles.moderator}>`,
          embeds: [embed({ tag: "[MOD]", title: "Needs review", description, fields, color: COLORS.mod })],
          allowed_mentions: { roles: [config.roles.moderator] },
        });
      } catch (error) {
        console.warn(`[marea-bot] No se pudo avisar al staff: ${error.message}`);
      }
    },
  };
}
