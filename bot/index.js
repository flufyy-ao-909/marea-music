import { closeSync, openSync, readFileSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, Events, GatewayIntentBits, Partials } from "discord.js";
import { config } from "./config.js";
import { createAudit } from "./logger.js";
import { registerAutomod } from "./features/automod.js";
import { registerHoneypot } from "./features/honeypot.js";
import { registerOnboarding } from "./features/onboarding.js";
import { registerSelfRoles } from "./features/self-roles.js";
import { registerSuggestions } from "./features/suggestions.js";
import { registerVerification } from "./features/verification.js";

/** Código de salida con el que start-bot.cmd sabe que no debe relanzar nada. */
const ALREADY_RUNNING = 78;

const LOCK_PATH = join(dirname(fileURLToPath(import.meta.url)), ".marea-bot.lock");
const HEARTBEAT_PATH = join(dirname(fileURLToPath(import.meta.url)), ".marea-bot.heartbeat");
const HEARTBEAT_EVERY_MS = 20_000;
const GATEWAY_DOWN_LIMIT_MS = 10 * 60_000;

function readLock() {
  try {
    return JSON.parse(readFileSync(LOCK_PATH, "utf8"));
  } catch {
    return null;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: el proceso existe pero es de otro usuario; cualquier otro error, no existe.
    return error?.code === "EPERM";
  }
}

/**
 * Solo una instancia por carpeta: el acceso de arranque de Windows y el doble
 * clic en start-bot.cmd no deben acabar en dos bots conectados al mismo
 * servidor (reacciones y avisos duplicados).
 */
function acquireLock() {
  const existing = readLock();

  if (existing?.pid && isAlive(existing.pid)) return { ok: false, pid: existing.pid };

  if (existing) {
    console.warn(`[marea-bot] Lock huérfano de PID ${existing.pid}; lo reemplazo.`);
  }

  const fd = openSync(LOCK_PATH, "w");
  writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
  closeSync(fd);

  const release = () => {
    const current = readLock();
    if (!current || current.pid !== process.pid) return;
    try {
      unlinkSync(LOCK_PATH);
    } catch {
      // Ya no está; nada que limpiar.
    }
  };

  process.on("exit", release);
  return { ok: true };
}

const lock = acquireLock();

if (!lock.ok) {
  console.warn(`[marea-bot] Ya hay una instancia corriendo (PID ${lock.pid}). No arranco otra.`);
  process.exit(ALREADY_RUNNING);
}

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

let lastReadyAt = 0;

/**
 * Deja constancia de que el proceso sigue vivo y del estado del gateway.
 * watchdog.js lo lee: sin latido fresco, o sin conexión durante demasiado
 * tiempo, reinicia el bot. Si escribir el latido falla, el bot sigue igual.
 */
function writeHeartbeat() {
  try {
    writeFileSync(
      HEARTBEAT_PATH,
      JSON.stringify({ pid: process.pid, at: Date.now(), ws: client.ws.status, readyAt: lastReadyAt }),
    );
  } catch {
    // El latido ayuda al vigilante; nunca es condición para seguir vivo.
  }
}

const heartbeat = setInterval(writeHeartbeat, HEARTBEAT_EVERY_MS);
heartbeat.unref();
writeHeartbeat();
process.on("exit", () => {
  try {
    unlinkSync(HEARTBEAT_PATH);
  } catch {
    // Ya no está; nada que limpiar.
  }
});

// discord.js reconecta solo; esto cubre el caso de un gateway que no vuelve.
const gatewayGuard = setInterval(() => {
  if (client.ws.status === 0) {
    lastReadyAt = Date.now();
    return;
  }
  if (lastReadyAt && Date.now() - lastReadyAt > GATEWAY_DOWN_LIMIT_MS) {
    console.error("[marea-bot] 10 minutos sin gateway; el vigilante me reinicia.");
    process.exit(1);
  }
}, 60_000);
gatewayGuard.unref();

client.once(Events.ClientReady, (ready) => {
  lastReadyAt = Date.now();
  writeHeartbeat();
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
