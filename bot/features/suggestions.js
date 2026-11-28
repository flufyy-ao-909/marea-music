import { Events } from "discord.js";
import { truncate } from "../logger.js";

const UP = "👍";
const DOWN = "👎";

function threadName(content) {
  const firstLine = content.split("\n").find((line) => line.trim().length > 0) ?? "Sugerencia";
  const clean = firstLine.replace(/[`*_~|>#]/g, "").replace(/\s+/g, " ").trim();
  return truncate(clean || "Sugerencia", 90);
}

/**
 * Sugerencias: reacciones de voto automáticas, hilo de debate y registro
 * `[SUGGESTION]` en el feed de auditoría.
 */
export function registerSuggestions(client, config, audit) {
  client.on(Events.MessageCreate, async (message) => {
    if (!message.inGuild() || message.author.bot) return;
    if (message.channelId !== config.channels.suggestions) return;

    await message.react(UP).catch((error) => {
      console.warn(`[marea-bot] No se pudo reaccionar con ${UP}: ${error.message}`);
    });
    await message.react(DOWN).catch((error) => {
      console.warn(`[marea-bot] No se pudo reaccionar con ${DOWN}: ${error.message}`);
    });

    let threadId = null;
    try {
      const thread = await message.startThread({
        name: threadName(message.content),
        autoArchiveDuration: 10_080,
        reason: "Marea: hilo de debate de la sugerencia",
      });
      threadId = thread.id;

      await thread.send({
        content: [
          `Debate de la sugerencia de ${message.author}.`,
          "",
          "Qué ayuda a decidir: el caso de uso, cómo lo resuelves hoy y qué esperarías de Marea.",
          "Los votos del mensaje original son los que cuentan.",
        ].join("\n"),
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.warn(`[marea-bot] No se pudo abrir el hilo: ${error.message}`);
    }

    await audit.suggestion({
      title: "Nueva sugerencia",
      description: truncate(message.content || "(sin texto)", 500),
      fields: [
        { name: "Autor", value: `${message.author} (\`${message.author.id}\`)`, inline: true },
        { name: "Mensaje", value: `\`${message.id}\``, inline: true },
        { name: "Hilo", value: threadId ? `<#${threadId}>` : "no creado", inline: true },
      ],
    });
  });
}
