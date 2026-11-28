import { Events } from "discord.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Onboarding: al entrar, da el rol `Miembro`, saluda en #👋・introductions,
 * manda un DM con las reglas y los self-roles, y registra `[JOIN]`.
 */
export function registerOnboarding(client, config, audit) {
  client.on(Events.GuildMemberAdd, async (member) => {
    if (member.guild.id !== config.guildId || member.user.bot) return;

    const memberRole = member.guild.roles.cache.get(config.roles.member);
    let roleAssigned = false;

    if (memberRole) {
      const me = member.guild.members.me;
      if (me && me.roles.highest.comparePositionTo(memberRole) > 0) {
        try {
          await member.roles.add(memberRole, "Marea: member onboarding");
          roleAssigned = true;
        } catch (error) {
          console.warn(`[marea-bot] No se pudo dar el rol Miembro a ${member.id}: ${error.message}`);
        }
      }
    }

    const welcomeChannel = member.guild.channels.cache.get(config.channels.introductions);
    if (welcomeChannel?.isTextBased()) {
      await welcomeChannel
        .send({
          content: [
            `👋 Welcome, ${member}!`,
            "",
            `Start here: read <#${config.channels.rules}> and pick your roles in <#${config.channels.selfRoles}>.`,
            `Tell us what you are listening to in <#${config.channels.introductions}> — one line is enough.`,
          ].join("\n"),
          allowedMentions: { users: [member.id] },
        })
        .catch((error) => console.warn(`[marea-bot] No se pudo saludar a ${member.id}: ${error.message}`));
    }

    await member
      .send({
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
      .catch(() => {
        /* El usuario tiene los DMs cerrados: no es un error. */
      });

    await audit.join({
      title: "Member joined",
      description: `${member} (\`${member.user.username}\`)`,
      fields: [
        { name: "User", value: `\`${member.id}\``, inline: true },
        { name: "Account created", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
        { name: "Member role", value: roleAssigned ? "assigned" : "pending (role hierarchy)", inline: true },
        { name: "Members", value: `${member.guild.memberCount}`, inline: true },
      ],
    });
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    if (member.guild.id !== config.guildId) return;

    const joinedDays = member.joinedTimestamp
      ? Math.max(0, Math.round((Date.now() - member.joinedTimestamp) / DAY_MS))
      : null;

    await audit.join({
      title: "Member left",
      description: `${member.user.username} (\`${member.id}\`)`,
      fields: [
        ...(joinedDays === null ? [] : [{ name: "Stayed", value: `${joinedDays} day(s)`, inline: true }]),
        { name: "Members", value: `${member.guild.memberCount}`, inline: true },
      ],
    });
  });
}
