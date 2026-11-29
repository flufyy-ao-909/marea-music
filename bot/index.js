import { Client, Events, GatewayIntentBits, Partials } from "discord.js";
import { config } from "./config.js";
import { createAudit } from "./logger.js";
import { registerAutomod } from "./features/automod.js";
import { registerHoneypot } from "./features/honeypot.js";
import { registerOnboarding } from "./features/onboarding.js";
import { registerSelfRoles } from "./features/self-roles.js";
import { registerSuggestions } from "./features/suggestions.js";
import { registerVerification } from "./features/verification.js";

/** Intents que dependen de lo que devuelva la sonda de Message Content. */
function buildIntents(contentIntent) {
  const intents = [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
  ];

  if (contentIntent) intents.push(GatewayIntentBits.MessageContent);
  if (config.memberIntent) intents.push(GatewayIntentBits.GuildMembers);

  return intents;
}

/**
 * El gateway rechaza el login si el portal tiene desactivado el intent
 * privilegiado de Message Content. Antes eso tumbaba el proceso (y el
 * supervisor lo relanzaba en bucle, así que el bot parecía apagarse). Se
 * comprueba con un cliente ligero y, si no está disponible, se arranca sin él.
 */
async function probeContentIntent() {
  const probe = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.MessageContent] });

  try {
    await probe.login(config.token);
    return true;
  } catch (error) {
    const disallowed = String(error?.message ?? "").includes("disallowed intents");
    if (!disallowed) throw error;
    return false;
  } finally {
    await probe.destroy().catch(() => {});
  }
}

const contentIntent = config.contentIntent ? await probeContentIntent() : false;

if (!contentIntent) {
  console.warn(
    "[marea-bot] MESSAGE_CONTENT_INTENT=false: los mensajes llegan vacíos, así que la automoderación de términos y enlaces no puede actuar. Actívalo en el portal (Applications → Bot → Privileged Gateway Intents).",
  );
}

if (!config.memberIntent) {
  console.warn(
    "[marea-bot] MEMBER_INTENT=false: sin bienvenidas ni despedidas. Activa 'Server Members Intent' en el portal.",
  );
}

const client = new Client({
  intents: buildIntents(contentIntent),
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember],
});

const audit = createAudit(client, config);

registerOnboarding(client, config, audit);
registerAutomod(client, config, audit);
registerSuggestions(client, config, audit);
registerSelfRoles(client, config);
registerVerification(client, config, audit);
registerHoneypot(client, config, audit);

client.once(Events.ClientReady, (ready) => {
  console.log(`[marea-bot] Conectado como ${ready.user.tag} (${ready.guilds.cache.size} servidor(es)).`);
});

client.on(Events.Error, (error) => {
  console.error("[marea-bot] Error del cliente:", error);
});

client.on(Events.Warn, (message) => {
  console.warn("[marea-bot] Aviso:", message);
});

// Una promesa suelta no debe tumbar el bot: se registra y se sigue.
process.on("unhandledRejection", (reason) => {
  console.error("[marea-bot] Promesa rechazada sin capturar:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[marea-bot] Excepción sin capturar:", error);
});

async function shutdown(signal) {
  console.log(`[marea-bot] Cerrando (${signal}).`);
  await client.destroy().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await client.login(config.token);
} catch (error) {
  const message = String(error?.message ?? error);
  if (message.includes("token") || message.includes("401")) {
    console.error("[marea-bot] El DISCORD_TOKEN no es válido o fue restablecido. Genera uno nuevo en el portal.");
  } else if (message.includes("disallowed intents")) {
    console.error("[marea-bot] El portal tiene intents privilegiados desactivados. Revisa Privileged Gateway Intents.");
  } else {
    console.error("[marea-bot] No se pudo conectar:", error);
  }
  process.exit(1);
}
