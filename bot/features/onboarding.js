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
          await member.roles.add(memberRole, "Marea: alta de miembro");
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
            `👋 ¡Bienvenido, ${member}!`,
            "",
            `Aquí se empieza: lee <#${config.channels.rules}> y elige tus roles en <#${config.channels.selfRoles}>.`,
            `Cuéntanos qué escuchas en <#${config.channels.introductions}> — con una línea basta.`,
          ].join("\n"),
          allowedMentions: { users: [member.id] },
        })
        .catch((error) => console.warn(`[marea-bot] No se pudo saludar a ${member.id}: ${error.message}`));
    }

    await member
      .send({
        content: [
          `¡Bienvenido a Marea Music, ${member.user.username}!`,
          "",
          "En el servidor tienes todo:",
          "• Reglas y convivencia",
          "• Roles de notificaciones (beta, anuncios, recomendaciones)",
          "• Sugerencias y reportes de errores para la app",
          "",
          "Si algo no funciona en la app, cuéntalo en el canal de bug-reports.",
        ].join("\n"),
      })
      .catch(() => {
        /* El usuario tiene los DMs cerrados: no es un error. */
      });

    await audit.join({
      title: "Miembro añadido",
      description: `${member} (\`${member.user.username}\`)`,
      fields: [
        { name: "Usuario", value: `\`${member.id}\``, inline: true },
        { name: "Cuenta creada", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
        { name: "Rol Miembro", value: roleAssigned ? "asignado" : "pendiente (jerarquía)", inline: true },
        { name: "Miembros", value: `${member.guild.memberCount}`, inline: true },
      ],
    });
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    if (member.guild.id !== config.guildId) return;

    const joinedDays = member.joinedTimestamp
      ? Math.max(0, Math.round((Date.now() - member.joinedTimestamp) / DAY_MS))
      : null;

    await audit.join({
      title: "Miembro salió",
      description: `${member.user.username} (\`${member.id}\`)`,
      fields: [
        ...(joinedDays === null ? [] : [{ name: "Estuvo", value: `${joinedDays} día(s)`, inline: true }]),
        { name: "Miembros", value: `${member.guild.memberCount}`, inline: true },
      ],
    });
  });
}
