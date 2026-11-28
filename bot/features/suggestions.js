import { Events } from "discord.js";
import { truncate } from "../logger.js";

const UP = "👍";
const DOWN = "👎";

function threadName(content) {
  const firstLine = content.split("\n").find((line) => line.trim().length > 0) ?? "Suggestion";
  const clean = firstLine.replace(/[`*_~|>#]/g, "").replace(/\s+/g, " ").trim();
  return truncate(clean || "Suggestion", 90);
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
        reason: "Marea: suggestion discussion thread",
      });
      threadId = thread.id;

      await thread.send({
        content: [
          `Discussion thread for the suggestion from ${message.author}.`,
          "",
          "What helps us decide: the use case, how you solve it today and what you would expect from Marea.",
          "The votes on the original message are the ones that count.",
        ].join("\n"),
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.warn(`[marea-bot] No se pudo abrir el hilo: ${error.message}`);
    }

    await audit.suggestion({
      title: "New suggestion",
      description: truncate(message.content || "(no text)", 500),
      fields: [
        { name: "Author", value: `${message.author} (\`${message.author.id}\`)`, inline: true },
        { name: "Message", value: `\`${message.id}\``, inline: true },
        { name: "Thread", value: threadId ? `<#${threadId}>` : "not created", inline: true },
      ],
    });
  });
}
