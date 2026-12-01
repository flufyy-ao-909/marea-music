/** IDs del servidor Marea Music; los mismos que usa el bot de Node. */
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

export const ROLES = {
  member: "1576165671023415347",
  collaborator: "1576165672189300948",
  moderator: "1576165672181039254",
  betaTester: "1576178014432264195",
  announcements: "1576178013324841154",
  recommendations: "1576178013681360906",
};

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

export const SELF_ROLES = [
  { emoji: "🧪", roleId: ROLES.betaTester, label: "Beta Tester" },
  { emoji: "📢", roleId: ROLES.announcements, label: "Announcements" },
  { emoji: "🎧", roleId: ROLES.recommendations, label: "Recommendations" },
];

const envString = (env, name, fallback) => {
  const value = env[name];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
};

const envNumber = (env, name, fallback) => {
  const value = Number.parseInt(envString(env, name, ""), 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const envList = (env, name, fallback) => {
  const value = envString(env, name, "");
  if (!value) return [...fallback];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
};

export function buildConfig(env) {
  return {
    token: envString(env, "DISCORD_TOKEN", ""),
    guildId: envString(env, "DISCORD_GUILD_ID", "1575554789453070530"),
    channels: {
      introductions: envString(env, "INTRODUCTIONS_CHANNEL_ID", CHANNELS.introductions),
      rules: envString(env, "RULES_CHANNEL_ID", CHANNELS.rules),
      selfRoles: envString(env, "SELF_ROLES_CHANNEL_ID", CHANNELS.selfRoles),
      suggestions: envString(env, "SUGGESTIONS_CHANNEL_ID", CHANNELS.suggestions),
      auditLog: envString(env, "AUDIT_LOG_CHANNEL_ID", CHANNELS.auditLog),
      staff: envString(env, "STAFF_CHANNEL_ID", CHANNELS.staff),
    },
    roles: {
      member: envString(env, "MEMBER_ROLE_ID", ROLES.member),
      moderator: envString(env, "MOD_ROLE_ID", ROLES.moderator),
    },
    selfRolesMessageId: envString(env, "SELF_ROLES_MESSAGE_ID", "1576185512560165008"),
    verifyChannelId: envString(env, "VERIFY_CHANNEL_ID", "1576187398704857170"),
    verifyMessageId: envString(env, "VERIFY_MESSAGE_ID", "1576187602175000620"),
    verifyRoleId: envString(env, "VERIFY_ROLE_ID", "1576187325220917320"),
    appUrl: envString(env, "MAREA_APP_URL", "").replace(/\/+$/, ""),
    sharedSecret: envString(env, "BOT_SHARED_SECRET", ""),
    foundersChannelId: envString(env, "FOUNDERS_CHANNEL_ID", CHANNELS.botCommands),
    foundersMessageId: envString(env, "FOUNDERS_MESSAGE_ID", ""),
    foundersRefreshMinutes: envNumber(env, "FOUNDERS_REFRESH_MINUTES", 10),
    honeypot: {
      channelId: envString(env, "HONEYPOT_CHANNEL_ID", "1576187398348476426"),
      timeoutMinutes: envNumber(env, "HONEYPOT_TIMEOUT_MINUTES", 1440),
    },
    memberIntent: envString(env, "MEMBER_INTENT", "true") !== "false",
    contentIntent: envString(env, "MESSAGE_CONTENT_INTENT", "true") !== "false",
    automod: {
      ignoredChannels: envList(env, "AUTOMOD_IGNORED_CHANNEL_IDS", DEFAULT_IGNORED_CHANNELS),
      blockedTerms: envList(env, "AUTOMOD_BLOCKED_TERMS", DEFAULT_BLOCKED_TERMS),
      blockedDomains: envList(env, "AUTOMOD_BLOCKED_DOMAINS", []),
      strikeLimit: envNumber(env, "AUTOMOD_STRIKE_LIMIT", 2),
      strikeWindowHours: envNumber(env, "AUTOMOD_STRIKE_WINDOW_HOURS", 24),
      timeoutMinutes: envNumber(env, "AUTOMOD_TIMEOUT_MINUTES", 60),
    },
  };
}
