import { SELF_ROLES } from "./config.js";
import { truncate } from "./audit.js";

const INVITE_PATTERN =
  /(?:https?:\/\/)?(?:discord\.gg|discord(?:app)?\.com\/invite|discord\.me|dsc\.gg)\/[\w-]+/i;
const URL_PATTERN = /(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:\/\S*)?/gi;
const VOTE_UP = "👍";
const VOTE_DOWN = "👎";
const VERIFY_EMOJI = "✅";
const ADMINISTRATOR = 8n;
const MANAGE_GUILD = 32n;

const threadName = (content) => {
  const firstLine = String(content ?? "").split("\n").find((line) => line.trim().length > 0) ?? "Suggestion";
  const clean = firstLine.replace(/[`*_~|>#]/g, "").replace(/\s+/g, " ").trim();
  return truncate(clean || "Suggestion", 90) || "Suggestion";
};

/**
 * Toda la lógica del bot, sin depender de discord.js: los eventos llegan ya
 * decodificados desde el gateway y las acciones salen por REST.
 */
export function createFeatures({ rest, config, audit, storage, cache }) {
  const isStaff = (roles = []) =>
    roles.includes(config.roles.moderator) || roles.some((roleId) => cache.staffRoles.has(roleId));

  const channelParent = (channelId) => cache.channels.get(channelId)?.parent_id ?? null;

  /** Devuelve el motivo de la infracción o null si el mensaje es aceptable. */
  function inspect(content) {
    const haystack = String(content ?? "").toLowerCase();

    for (const term of config.automod.blockedTerms) {
      if (haystack.includes(term.toLowerCase())) {
        return { label: "Blocked term", detail: `\`${term}\`` };
      }
    }

    if (INVITE_PATTERN.test(content)) {
      return { label: "Invite to another server", detail: "Discord invite link" };
    }

    for (const match of String(content ?? "").matchAll(URL_PATTERN)) {
      const domain = match[1]?.toLowerCase().replace(/^www\./, "");
      if (!domain) continue;
      if (config.automod.blockedDomains.some((blocked) => domain === blocked || domain.endsWith(`.${blocked}`))) {
        return { label: "Blocked link", detail: `\`${domain}\`` };
      }
    }

    return null;
  }

  async function countStrike(userId) {
    const key = `strikes:${userId}`;
    const now = Date.now();
    const since = now - config.automod.strikeWindowHours * 60 * 60 * 1000;
    const history = ((await storage.get(key)) ?? []).filter((timestamp) => timestamp >= since);
    history.push(now);
    await storage.put(key, history);
    return history.length;
  }

  async function honeypot(message, roles) {
    const inTrap =
      message.channel_id === config.honeypot.channelId || channelParent(message.channel_id) === config.honeypot.channelId;
    if (!inTrap) return false;
    if (message.author?.bot) return true;
    if (isStaff(roles)) return true;

    const deleted = await rest
      .deleteMessage(message.channel_id, message.id)
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo borrar el mensaje del honeypot ${message.id}: ${error.message}`);
        return false;
      });

    const muted = await rest
      .timeoutMember(config.guildId, message.author.id, config.honeypot.timeoutMinutes, "Marea: honeypot triggered")
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo aplicar timeout del honeypot a ${message.author.id}: ${error.message}`);
        return false;
      });

    await audit.mod({
      title: "Honeypot triggered",
      description: [
        deleted ? "Message deleted." : "Message detected (could not delete it: missing permissions).",
        muted
          ? `Timed out for ${config.honeypot.timeoutMinutes} min.`
          : "No timeout applied (missing permissions or role hierarchy).",
      ].join(" "),
      fields: [
        { name: "Author", value: `<@${message.author.id}> (\`${message.author.id}\`)`, inline: true },
        { name: "Channel", value: `<#${config.honeypot.channelId}>`, inline: true },
        {
          name: "Message",
          value: message.content?.trim() ? truncate(message.content, 300) : "(no text)",
        },
      ],
    });
    return true;
  }

  async function suggestions(message) {
    if (message.channel_id !== config.channels.suggestions) return false;

    await rest
      .addReaction(message.channel_id, message.id, VOTE_UP)
      .catch((error) => console.warn(`[marea-bot] No se pudo reaccionar con ${VOTE_UP}: ${error.message}`));
    await rest
      .addReaction(message.channel_id, message.id, VOTE_DOWN)
      .catch((error) => console.warn(`[marea-bot] No se pudo reaccionar con ${VOTE_DOWN}: ${error.message}`));

    let threadId = null;
    try {
      const thread = await rest
        .startThread(message.channel_id, message.id, threadName(message.content))
        .catch(() => rest.call("POST", `/channels/${message.channel_id}/messages/${message.id}/threads`, {
          name: threadName(message.content),
          auto_archive_duration: 1440,
        }));
      threadId = thread?.id ?? null;

      if (threadId) {
        await rest
          .sendMessage(threadId, {
            content: [
              `Discussion thread for the suggestion from <@${message.author.id}>.`,
              "",
              "What helps us decide: the use case, how you solve it today and what you would expect from Marea.",
              "The votes on the original message are the ones that count.",
            ].join("\n"),
            allowed_mentions: { parse: [] },
          })
          .catch(() => {});
      }
    } catch (error) {
      console.warn(`[marea-bot] No se pudo abrir el hilo: ${error.message}`);
    }

    await audit.suggestion({
      title: "New suggestion",
      description: truncate(message.content || "(no text)", 500),
      fields: [
        { name: "Author", value: `<@${message.author.id}> (\`${message.author.id}\`)`, inline: true },
        { name: "Message", value: `\`${message.id}\``, inline: true },
        { name: "Thread", value: threadId ? `<#${threadId}>` : "not created", inline: true },
      ],
    });
    return true;
  }

  async function automod(message, roles) {
    if (message.author?.bot) return;
    if (config.automod.ignoredChannels.includes(message.channel_id)) return;
    if (isStaff(roles)) return;

    const verdict = inspect(message.content);
    if (!verdict) return;

    const deleted = await rest
      .deleteMessage(message.channel_id, message.id)
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo borrar el mensaje ${message.id}: ${error.message}`);
        return false;
      });

    const count = await countStrike(message.author.id);

    await audit.mod({
      title: verdict.label,
      description: deleted
        ? "Message deleted."
        : "Message detected (could not delete it: missing permissions).",
      fields: [
        { name: "Author", value: `<@${message.author.id}> (\`${message.author.id}\`)`, inline: true },
        { name: "Channel", value: `<#${message.channel_id}>`, inline: true },
        { name: "Match", value: verdict.detail, inline: true },
        { name: "Message", value: truncate(message.content || "(no text)", 300) },
        { name: "Strikes", value: `${count} in ${config.automod.strikeWindowHours} h`, inline: true },
      ],
    });

    await rest
      .directMessage(message.author.id, {
        content: [
          `Your message in **Marea Music** was deleted.`,
          `Reason: ${verdict.label.toLowerCase()}.`,
          "",
          "Please read the server rules; if you think this is a mistake, contact the team.",
        ].join("\n"),
      })
      .catch(() => {});

    if (count < config.automod.strikeLimit) return;

    const muted = await rest
      .timeoutMember(
        config.guildId,
        message.author.id,
        config.automod.timeoutMinutes,
        `Marea: ${verdict.label} (${count} strikes)`,
      )
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo aplicar timeout a ${message.author.id}: ${error.message}`);
        return false;
      });

    await audit.staffAlert(
      muted
        ? `<@${message.author.id}> timed out for ${config.automod.timeoutMinutes} min after ${count} strikes.`
        : `<@${message.author.id}> has ${count} strikes, but the bot could not apply the timeout (check permissions and role hierarchy).`,
      [
        { name: "Channel", value: `<#${message.channel_id}>`, inline: true },
        { name: "Reason", value: `${verdict.label} (${verdict.detail})`, inline: true },
      ],
    );

    if (muted) await storage.delete(`strikes:${message.author.id}`);
  }

  async function onMessage(message) {
    if (!message?.guild_id || message.guild_id !== config.guildId) return;
    const roles = message.member?.roles ?? [];

    if (await honeypot(message, roles)) return;
    if (await suggestions(message)) return;
    await automod(message, roles);
  }

  async function onMemberAdd(member) {
    if (member.guild_id !== config.guildId || member.user?.bot) return;
    const userId = member.user.id;

    const roleAssigned = await rest
      .addRole(config.guildId, userId, config.roles.member)
      .then(() => true)
      .catch((error) => {
        console.warn(`[marea-bot] No se pudo dar el rol Miembro a ${userId}: ${error.message}`);
        return false;
      });

    await rest
      .sendMessage(config.channels.introductions, {
        content: [
          `👋 Welcome, <@${userId}>!`,
          "",
          `Start here: read <#${config.channels.rules}> and pick your roles in <#${config.channels.selfRoles}>.`,
          `Tell us what you are listening to in <#${config.channels.introductions}> — one line is enough.`,
        ].join("\n"),
        allowed_mentions: { users: [userId] },
      })
      .catch((error) => console.warn(`[marea-bot] No se pudo saludar a ${userId}: ${error.message}`));

    await rest
      .directMessage(userId, {
        content: [
          `Welcome to Marea Music, ${member.user.username}!`,
          "",
          `First step: react with ✅ in <#${config.verifyChannelId}>. That is what opens the rest of the server.`,
          "",
          "Everything lives on the server:",
          "• Rules and how we get along",
          "• Notification roles (beta, announcements, recommendations)",
          "• Suggestions and bug reports for the app",
          "",
          "If something is broken in the app, tell us in the bug-reports channel.",
        ].join("\n"),
      })
      .catch(() => {});

    await audit.join({
      title: "Member joined",
      description: `<@${userId}> (\`${member.user.username}\`)`,
      fields: [
        { name: "User", value: `\`${userId}\``, inline: true },
        {
          name: "Account created",
          value: member.user.created_at ? `<t:${Math.floor(Date.parse(member.user.created_at) / 1000)}:R>` : "unknown",
          inline: true,
        },
        { name: "Member role", value: roleAssigned ? "assigned" : "pending (role hierarchy)", inline: true },
        { name: "Members", value: `${cache.memberCount + 1}`, inline: true },
      ],
    });
    cache.memberCount += 1;
  }

  async function onMemberRemove(member) {
    if (member.guild_id !== config.guildId) return;
    const joinedDays = member.joined_at
      ? Math.max(0, Math.round((Date.now() - Date.parse(member.joined_at)) / 86_400_000))
      : null;

    await audit.join({
      title: "Member left",
      description: `${member.user?.username ?? "unknown"} (\`${member.user?.id ?? "?"}\`)`,
      fields: [
        ...(joinedDays === null ? [] : [{ name: "Stayed", value: `${joinedDays} day(s)`, inline: true }]),
        { name: "Members", value: `${Math.max(0, cache.memberCount - 1)}`, inline: true },
      ],
    });
    cache.memberCount = Math.max(0, cache.memberCount - 1);
  }

  function selfRoleFor(messageId, emoji) {
    if (messageId !== config.selfRolesMessageId) return null;
    return SELF_ROLES.find((entry) => entry.emoji === emoji) ?? null;
  }

  async function onReactionAdd(reaction) {
    if (reaction.guild_id !== config.guildId) return;
    const userId = reaction.user_id;
    if (reaction.member?.user?.bot) return;
    const emoji = reaction.emoji?.name ?? "";

    const selfRole = selfRoleFor(reaction.message_id, emoji);
    if (selfRole) {
      await rest
        .addRole(config.guildId, userId, selfRole.roleId)
        .catch((error) => console.warn(`[marea-bot] No se pudo dar ${selfRole.label} a ${userId}: ${error.message}`));
      return;
    }

    if (reaction.message_id !== config.verifyMessageId || emoji !== VERIFY_EMOJI) return;

    const status = await linkStatus(userId);
    if (status === "not_linked") {
      await promptLink(userId, reaction.channel_id);
      await rest
        .removeUserReaction(reaction.channel_id, reaction.message_id, VERIFY_EMOJI, userId)
        .catch(() => {});
      return;
    }

    await grantVerified(userId);
  }

  async function onReactionRemove(reaction) {
    if (reaction.guild_id !== config.guildId) return;
    const selfRole = selfRoleFor(reaction.message_id, reaction.emoji?.name ?? "");
    if (!selfRole) return;
    await rest
      .removeRole(config.guildId, reaction.user_id, selfRole.roleId)
      .catch((error) =>
        console.warn(`[marea-bot] No se pudo quitar ${selfRole.label} a ${reaction.user_id}: ${error.message}`),
      );
  }

  /**
   * "linked" cuando Marea conoce esa cuenta de Discord, "not_linked" cuando no,
   * "unknown" cuando el endpoint no responde (una caída de Marea no cierra el servidor).
   */
  async function linkStatus(discordId) {
    const appUrl = config.appUrl;
    if (!appUrl) return "unknown";
    try {
      const url = new URL("/api/discord/verify", appUrl);
      url.searchParams.set("discord_id", discordId);
      const response = await fetch(url, {
        headers: config.sharedSecret ? { "x-bot-secret": config.sharedSecret } : {},
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return "unknown";
      const data = await response.json().catch(() => null);
      if (data?.linked === true) return "linked";
      if (data?.linked === false) return "not_linked";
      return "unknown";
    } catch {
      return "unknown";
    }
  }

  async function grantVerified(userId) {
    const already = await rest
      .guildMember(config.guildId, userId)
      .then((member) => (member.roles ?? []).includes(config.verifyRoleId))
      .catch(() => false);
    if (already) return false;

    try {
      await rest.addRole(config.guildId, userId, config.verifyRoleId);
      await audit.system("Member verified", `<@${userId}> (\`${userId}\`) unlocked the server.`);
      await rest
        .directMessage(userId, {
          content: "**Verified.** Every channel is open now — say hi in the general channel.",
        })
        .catch(() => {});
      return true;
    } catch (error) {
      console.warn(`[marea-bot] No se pudo verificar a ${userId}: ${error.message}`);
      await audit.system(
        "Verification failed",
        `<@${userId}> (\`${userId}\`) reacted ✅ but the role could not be assigned: ${error.message}`,
      );
      return false;
    }
  }

  async function promptLink(userId, channelId) {
    const authorizeUrl = config.appUrl ? `${config.appUrl}/api/discord/join` : "";
    const lines = [
      "**Un paso más para verificarte.**",
      "Marea pide que vincules tu cuenta de Discord: así el rol solo lo recibe gente real.",
      authorizeUrl ? `Abre este enlace y autoriza: ${authorizeUrl}` : "Abre Marea → Ajustes → Verificar con Discord.",
      "Después vuelve a reaccionar ✅ en el canal de verificación.",
    ];

    const sent = await rest
      .directMessage(userId, { content: lines.join("\n") })
      .then(() => true)
      .catch(() => false);

    if (!sent) {
      await rest
        .sendMessage(channelId, { content: `<@${userId}>, vincula tu Discord para verificarte: ${authorizeUrl || "Marea → Ajustes"}` })
        .catch(() => {});
    }

    await audit.system("Verification pending", `<@${userId}> (\`${userId}\`) reacted ✅ without a linked Marea account.`);
  }

  /** Reparte el rol a quien ya había reaccionado mientras el bot estaba caído. */
  async function verificationCatchUp() {
    if (!config.verifyMessageId) return;
    try {
      await rest.addReaction(config.verifyChannelId, config.verifyMessageId, VERIFY_EMOJI).catch(() => {});

      let after;
      let seen = 0;
      let granted = 0;
      let pending = 0;

      for (;;) {
        const users = await rest.reactionUsers(
          config.verifyChannelId,
          config.verifyMessageId,
          VERIFY_EMOJI,
          after,
        );
        if (!users?.length) break;

        for (const user of users) {
          after = user.id;
          if (user.bot) continue;
          seen += 1;
          const status = await linkStatus(user.id);
          if (status === "not_linked") {
            pending += 1;
            continue;
          }
          if (await grantVerified(user.id)) granted += 1;
        }

        if (users.length < 100) break;
      }

      console.log(
        `[marea-bot] Verificación lista: ${seen} reacción(es), ${granted} rol(es) recuperado(s), ${pending} sin vincular.`,
      );
    } catch (error) {
      console.warn(`[marea-bot] No se pudo preparar la verificación: ${error.message}`);
    }
  }

  async function onReady() {
    try {
      const [channels, roles, guild] = await Promise.all([
        rest.guildChannels(config.guildId),
        rest.guildRoles(config.guildId),
        rest.getGuild(config.guildId),
      ]);

      cache.channels = new Map((channels ?? []).map((channel) => [channel.id, channel]));
      cache.staffRoles = new Set(
        (roles ?? [])
          .filter((role) => {
            const permissions = BigInt(role.permissions ?? "0");
            return (permissions & ADMINISTRATOR) !== 0n || (permissions & MANAGE_GUILD) !== 0n;
          })
          .map((role) => role.id),
      );
      cache.memberCount = guild?.approximate_member_count ?? 0;

      for (const entry of SELF_ROLES) {
        await rest.addReaction(config.channels.selfRoles, config.selfRolesMessageId, entry.emoji).catch(() => {});
      }
    } catch (error) {
      console.warn(`[marea-bot] No se pudo preparar el servidor: ${error.message}`);
    }

    await verificationCatchUp();
  }

  return { onMessage, onMemberAdd, onMemberRemove, onReactionAdd, onReactionRemove, onReady };
}
