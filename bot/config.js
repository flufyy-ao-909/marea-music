/**
 * Configuración del bot de Discord de Marea Music.
 *
 * Los IDs por defecto son los del servidor `Marea Music`
 * (`1575554789453070530`), así que solo hace falta DISCORD_TOKEN y, si el
 * token pertenece a otro servidor, DISCORD_GUILD_ID.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Carga `.env` junto a este archivo sin depender de dotenv; lo ya definido manda. */
function loadEnvFile() {
  const path = join(dirname(fileURLToPath(import.meta.url)), ".env");
  if (!existsSync(path)) return;

  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

/** IDs de canal del servidor Marea Music. */
export const CHANNELS = {
  announcements: "1576165729504460923",
  rules: "1576165704191836331",
  links: "1576165703898370158",
  selfRoles: "1576177660172967986",
  general: "1575554790937596037",
  introductions: "1576165703323492403",
  music: "1576165703344459880",
  recommendations: "1576165703298580610",
  clips: "1575554790937596038",
  suggestions: "1576165731203026944",
  bugReports: "1576165730049597491",
  beta: "1576165729785348156",
  botCommands: "1576177711729213455",
  verify: "1576187398704857170",
  honeypot: "1576187398348476426",
  staff: "1576177716837748757",
  auditLog: "1576177712509358101",
};

/** Roles del servidor Marea Music. */
export const ROLES = {
  member: "1576165671023415347",
  collaborator: "1576165672189300948",
  moderator: "1576165672181039254",
  betaTester: "1576178014432264195",
  announcements: "1576178013324841154",
  recommendations: "1576178013681360906",
};

/** Términos de estafa usados por defecto; se pueden sustituir con AUTOMOD_BLOCKED_TERMS. */
const DEFAULT_BLOCKED_TERMS = [
  "free nitro",
  "nitro gratis",
  "free robux",
  "robux gratis",
  "steamgift",
  "steam gift",
  "crypto giveaway",
  "buy followers",
  "seguidores gratis",
];

/** Canales donde la automoderación no actúa: los gestionan personas o el propio bot. */
const DEFAULT_IGNORED_CHANNELS = [
  CHANNELS.announcements,
  CHANNELS.rules,
  CHANNELS.links,
  CHANNELS.selfRoles,
  CHANNELS.suggestions,
  CHANNELS.botCommands,
  CHANNELS.verify,
  CHANNELS.honeypot,
  CHANNELS.staff,
  CHANNELS.auditLog,
];

/** Emojis admitidos en #🎭・self-roles y el rol que dan. */
export const SELF_ROLES = [
  { emoji: "🧪", roleId: ROLES.betaTester, label: "Beta Tester" },
  { emoji: "📢", roleId: ROLES.announcements, label: "Announcements" },
  { emoji: "🎧", roleId: ROLES.recommendations, label: "Recommendations" },
];

const read = (name, fallback) => {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : fallback;
};

const readRequired = (name) => {
  const value = read(name, "");
  if (!value) {
    console.error(`[marea-bot] Falta la variable de entorno obligatoria ${name}.`);
    process.exit(1);
  }
  return value;
};

const readList = (name, fallback) => {
  const value = read(name, "");
  if (!value) return [...fallback];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
};

const readNumber = (name, fallback) => {
  const value = Number.parseInt(read(name, ""), 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const config = {
  token: readRequired("DISCORD_TOKEN"),
  guildId: read("DISCORD_GUILD_ID", "1575554789453070530"),
  channels: {
    introductions: read("INTRODUCTIONS_CHANNEL_ID", CHANNELS.introductions),
    rules: read("RULES_CHANNEL_ID", CHANNELS.rules),
    selfRoles: read("SELF_ROLES_CHANNEL_ID", CHANNELS.selfRoles),
    suggestions: read("SUGGESTIONS_CHANNEL_ID", CHANNELS.suggestions),
    auditLog: read("AUDIT_LOG_CHANNEL_ID", CHANNELS.auditLog),
    staff: read("STAFF_CHANNEL_ID", CHANNELS.staff),
  },
  roles: {
    member: read("MEMBER_ROLE_ID", ROLES.member),
    moderator: read("MOD_ROLE_ID", ROLES.moderator),
  },
  selfRolesMessageId: read("SELF_ROLES_MESSAGE_ID", "1576185512560165008"),
  verifyChannelId: read("VERIFY_CHANNEL_ID", "1576187398704857170"),
  /** Se rellena con el ID del mensaje publicado en #✅・verify. */
  verifyMessageId: read("VERIFY_MESSAGE_ID", "1576187602175000620"),
  verifyRoleId: read("VERIFY_ROLE_ID", "1576187325220917320"),
  /** URL pública de Marea; se usa para comprobar el vínculo y mandar el OAuth. */
  appUrl: read("MAREA_APP_URL", "").replace(/\/+$/, ""),
  /** Secreto compartido con el Worker para el endpoint /api/discord/verify. */
  sharedSecret: read("BOT_SHARED_SECRET", ""),
  honeypot: {
    channelId: read("HONEYPOT_CHANNEL_ID", "1576187398348476426"),
    timeoutMinutes: readNumber("HONEYPOT_TIMEOUT_MINUTES", 1440),
  },
  /** Los intents privilegiados solo se activan desde el portal. */
  memberIntent: read("MEMBER_INTENT", "true") !== "false",
  /** Sin este intent el gateway rechaza el login; la automoderación de texto no puede leer nada. */
  contentIntent: read("MESSAGE_CONTENT_INTENT", "true") !== "false",
  automod: {
    ignoredChannels: readList("AUTOMOD_IGNORED_CHANNEL_IDS", DEFAULT_IGNORED_CHANNELS),
    blockedTerms: readList("AUTOMOD_BLOCKED_TERMS", DEFAULT_BLOCKED_TERMS),
    blockedDomains: readList("AUTOMOD_BLOCKED_DOMAINS", []),
    strikeLimit: readNumber("AUTOMOD_STRIKE_LIMIT", 2),
    strikeWindowHours: readNumber("AUTOMOD_STRIKE_WINDOW_HOURS", 24),
    timeoutMinutes: readNumber("AUTOMOD_TIMEOUT_MINUTES", 60),
  },
};
