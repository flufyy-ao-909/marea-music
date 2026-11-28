import { Events, PermissionFlagsBits } from "discord.js";

function isStaff(member, config) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  return member.roles.cache.has(config.roles.moderator);
}

/**
 * Honeypot: `#🍯・spam-trap` solo lo ven quienes todavía no verificado el
 * servidor. Nadie tiene motivo para escribir ahí, así que cualquier mensaje es
 * spam de una cuenta automatizada: se borra, se registra y se aplica timeout.
 */
export function registerHoneypot(client, config, audit) {
  client.on(Events.MessageCreate, async (message) => {
    const inTrap =
      message.channelId === config.honeypot.channelId || message.channel?.parentId === config.honeypot.channelId;
    if (!inTrap) return;
    if (message.author.bot) return;

    const member = message.member;
    if (isStaff(member, config)) return;

    const deleted = await message
      .delete()
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo borrar el mensaje del honeypot ${message.id}: ${error.message}`);
        return false;
      });

    let muted = false;
    if (member) {
      muted = await member
        .timeout(config.honeypot.timeoutMinutes * 60 * 1000, "Marea: honeypot triggered")
        .then(() => true)
        .catch((error) => {
          console.warn(`[marea-bot] No se pudo aplicar timeout del honeypot a ${member.id}: ${error.message}`);
          return false;
        });
    }

    const minutes = config.honeypot.timeoutMinutes;
    await audit.mod({
      title: "Honeypot triggered",
      description: [
        deleted ? "Message deleted." : "Message detected (could not delete it: missing permissions).",
        muted
          ? `Timed out for ${minutes} min.`
          : "No timeout applied (missing permissions or role hierarchy).",
      ].join(" "),
      fields: [
        { name: "Author", value: `${message.author} (\`${message.author.id}\`)`, inline: true },
        { name: "Channel", value: `<#${config.honeypot.channelId}>`, inline: true },
        { name: "Message", value: message.content?.trim() ? message.content.slice(0, 300) : "(no text)", inline: false },
      ],
    });
  });
}
