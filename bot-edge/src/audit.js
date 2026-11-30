const COLORS = {
  join: 0x4d71ff,
  mod: 0xff5d5d,
  suggestion: 0x3ddc97,
  system: 0x8a8f98,
};

/** Recorta texto libre para que quepa en un embed. */
/** Marca de tiempo relativa de Discord, sin escribir `<t:` literal (esbuild lo lee como JSX). */
export const relative = (ms) => (ms ? "<" + "t:" + Math.floor(Number(ms) / 1000) + ":R>" : "nunca");

export const truncate = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

export function createAudit(rest, config) {
  let cachedOwnerId = null;

  /** El dueño del servidor recibe el aviso por DM: es la notificación que sí suena. */
  async function ownerOf() {
    if (cachedOwnerId) return cachedOwnerId;
    try {
      const guild = await rest.getGuild(config.guildId);
      cachedOwnerId = guild?.owner_id ?? null;
    } catch {
      cachedOwnerId = null;
    }
    return cachedOwnerId;
  }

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

    /** Aviso operativo al staff; `ping` solo para lo que exige atención ahora. */
    async staffNotice({ tag = "[ALERT]", title, description, fields = [], color = COLORS.mod, ping = false }) {
      let owner = null;
      let content;

      if (ping) {
        owner = await ownerOf();
        content = [
          `<@&${config.roles.moderator}>`,
          owner ? `<@${owner}>` : "",
        ]
          .filter(Boolean)
          .join(" ");
      }

      try {
        await rest.sendMessage(config.channels.staff, {
          ...(content ? { content } : {}),
          embeds: [embed({ tag, title, description, fields, color })],
          allowed_mentions: ping
            ? { roles: [config.roles.moderator], users: owner ? [owner] : [] }
            : { parse: [] },
        });
        return true;
      } catch (error) {
        console.warn(`[marea-bot] No se pudo avisar al staff: ${error.message}`);
        return false;
      }
    },

    /** El bot dejó de estar conectado: es lo único que merece despertar al staff. */
    async down(reason, fields = []) {
      const sent = await this.staffNotice({
        title: "marea_bot no está conectado",
        description: `El bot ha perdido la conexión con Discord: ${reason}. Se reintenta conectar cada minuto; este aviso no se repite hasta dentro de 30 min.`,
        fields,
        ping: true,
      });

      const owner = await ownerOf();
      if (owner) {
        await rest
          .directMessage(owner, {
            content: `⚠️ **marea_bot no está conectado.**\n\nMotivo: ${reason}.\n\nSe reintenta conectar cada minuto y te avisaré cuando vuelva.`,
          })
          .catch((error) => console.warn(`[marea-bot] No se pudo avisar por DM al dueño: ${error.message}`));
      }

      return sent;
    },

    async recovered(minutes) {
      const sent = await this.staffNotice({
        title: "marea_bot vuelve a estar en línea",
        description: `La conexión con Discord se ha restablecido tras unos ${minutes} min. No hace falta hacer nada.`,
        color: COLORS.join,
        ping: false,
      });

      const owner = await ownerOf();
      if (owner) {
        await rest
          .directMessage(owner, {
            content: `✅ **marea_bot vuelve a estar en línea** tras unos ${minutes} min. No hace falta hacer nada.`,
          })
          .catch(() => {});
      }

      return sent;
    },

    alertTest(health) {
      return this.staffNotice({
        title: "Prueba del aviso de caída",
        description:
          "Este mensaje solo comprueba que el aviso llega al canal. El bot está conectado ahora mismo; en una caída real este canal recibiría un aviso como este con mención al rol Moderador.",
        fields: [
          { name: "Estado", value: health.ready ? "conectado" : "sin sesión", inline: true },
          { name: "Socket", value: `${health.ws ?? "?"}`, inline: true },
          { name: "Último evento", value: relative(health.lastEventAt), inline: true },
        ],
        ping: false,
      });
    },
  };
}
