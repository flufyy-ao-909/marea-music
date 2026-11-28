import { Client, Events, GatewayIntentBits, Partials } from "discord.js";
import { config } from "./config.js";
import { createAudit } from "./logger.js";
import { registerAutomod } from "./features/automod.js";
import { registerHoneypot } from "./features/honeypot.js";
import { registerOnboarding } from "./features/onboarding.js";
import { registerSelfRoles } from "./features/self-roles.js";
import { registerSuggestions } from "./features/suggestions.js";
import { registerVerification } from "./features/verification.js";

const intents = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.GuildMessageReactions,
];

if (config.contentIntent) {
  intents.push(GatewayIntentBits.MessageContent);
} else {
  console.warn(
    "[marea-bot] MESSAGE_CONTENT_INTENT=false: los mensajes llegan vacíos, así que la automoderación de términos y enlaces no puede actuar.",
  );
}

if (config.memberIntent) {
  intents.push(GatewayIntentBits.GuildMembers);
} else {
  console.warn(
    "[marea-bot] MEMBER_INTENT=false: sin bienvenidas ni despedidas. Activa 'Server Members Intent' en el portal.",
  );
}

const client = new Client({
  intents,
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

async function shutdown(signal) {
  console.log(`[marea-bot] Cerrando (${signal}).`);
  await client.destroy().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await client.login(config.token);
