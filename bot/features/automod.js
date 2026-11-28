import { Events, PermissionFlagsBits } from "discord.js";
import { truncate } from "../logger.js";

const INVITE_PATTERN =
  /(?:https?:\/\/)?(?:discord\.gg|discord(?:app)?\.com\/invite|discord\.me|dsc\.gg)\/[\w-]+/i;

const URL_PATTERN = /(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:\/\S*)?/gi;

/** Marcas de tiempo de las infracciones recientes por usuario. */
const strikes = new Map();

function countStrike(userId, windowHours) {
  const now = Date.now();
  const since = now - windowHours * 60 * 60 * 1000;
  const history = (strikes.get(userId) ?? []).filter((timestamp) => timestamp >= since);
  history.push(now);
  strikes.set(userId, history);
  return history.length;
}

function isStaff(member, config) {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  return member.roles.cache.has(config.roles.moderator);
}

/** Devuelve el motivo de la infracción o null si el mensaje es aceptable. */
function inspect(content, config) {
  const haystack = content.toLowerCase();

  for (const term of config.automod.blockedTerms) {
    if (haystack.includes(term.toLowerCase())) {
      return { label: "Blocked term", detail: `\`${term}\`` };
    }
  }

  if (INVITE_PATTERN.test(content)) {
    return { label: "Invite to another server", detail: "Discord invite link" };
  }

  for (const match of content.matchAll(URL_PATTERN)) {
    const domain = match[1]?.toLowerCase().replace(/^www\./, "");
    if (!domain) continue;
    if (config.automod.blockedDomains.some((blocked) => domain === blocked || domain.endsWith(`.${blocked}`))) {
      return { label: "Blocked link", detail: `\`${domain}\`` };
    }
  }

  return null;
}

/**
 * Automoderación: borra el mensaje, lo registra como `[MOD]`, cuenta la
 * infracción y, al llegar al límite, aplica un timeout y avisa al staff.
 */
export function registerAutomod(client, config, audit) {
  client.on(Events.MessageCreate, async (message) => {
    if (!message.inGuild() || message.author.bot) return;
    if (message.guild.id !== config.guildId) return;
    if (config.automod.ignoredChannels.includes(message.channelId)) return;

    const member = message.member;
    if (!member || isStaff(member, config)) return;

    const verdict = inspect(message.content, config);
    if (!verdict) return;

    const deleted = await message
      .delete()
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo borrar el mensaje ${message.id}: ${error.message}`);
        return false;
      });

    const count = countStrike(member.id, config.automod.strikeWindowHours);

    await audit.mod({
      title: verdict.label,
      description: deleted
        ? "Message deleted."
        : "Message detected (could not delete it: missing permissions).",
      fields: [
        { name: "Author", value: `${member} (\`${member.id}\`)`, inline: true },
        { name: "Channel", value: `<#${message.channelId}>`, inline: true },
        { name: "Match", value: verdict.detail, inline: true },
        { name: "Message", value: truncate(message.content || "(no text)", 300) },
        {
          name: "Strikes",
          value: `${count} in ${config.automod.strikeWindowHours} h`,
          inline: true,
        },
      ],
    });

    await member
      .send({
        content: [
          `Your message in **Marea Music** (#${message.channel?.name ?? "channel"}) was deleted.`,
          `Reason: ${verdict.label.toLowerCase()}.`,
          "",
          "Please read the server rules; if you think this is a mistake, contact the team.",
        ].join("\n"),
      })
      .catch(() => {});

    if (count < config.automod.strikeLimit) return;

    const timeoutMs = config.automod.timeoutMinutes * 60 * 1000;
    const muted = await member
      .timeout(timeoutMs, `Marea: ${verdict.label} (${count} strikes)`)
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo aplicar timeout a ${member.id}: ${error.message}`);
        return false;
      });

    await audit.staffAlert(
      muted
        ? `${member} timed out for ${config.automod.timeoutMinutes} min after ${count} strikes.`
        : `${member} has ${count} strikes, but the bot could not apply the timeout (check permissions and role hierarchy).`,
      [
        { name: "Channel", value: `<#${message.channelId}>`, inline: true },
        { name: "Reason", value: `${verdict.label} (${verdict.detail})`, inline: true },
      ],
    );

    if (muted) strikes.delete(member.id);
  });
}
