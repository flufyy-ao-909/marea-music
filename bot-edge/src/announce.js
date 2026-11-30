import { CHANNELS } from "./config.js";

/**
 * Publica en #announcements las entradas del changelog web que aún no están en
 * el canal. Corre en el worker principal (no en el Durable Object) para que el
 * código nuevo se aplique en cada deploy, y no necesita storage: mira los
 * últimos mensajes del canal y compara títulos.
 */

const MAX_EMBEDS = 5;
const COLOR = 0xc9dd93;
const LOOKBACK = 40;

const titleOf = (entry) => `${entry.title} · ${entry.date}`.slice(0, 256);

const bulletList = (changes) => {
  const lines = changes
    .filter((change) => typeof change === "string" && change.trim())
    .map((change) => `• ${change.trim()}`);
  const text = lines.join("\n");
  return text.length > 1024 ? `${text.slice(0, 1020)}…` : text;
};

const toEmbed = (entry) => ({
  title: titleOf(entry),
  url: typeof entry.url === "string" && /^https?:\/\//.test(entry.url) ? entry.url : undefined,
  description: typeof entry.summary === "string" ? entry.summary.slice(0, 500) : undefined,
  color: COLOR,
  fields: [{ name: "Qué cambia", value: bulletList(entry.changes) }],
  footer: { text: "Marea Music · notas de la versión" },
});

export async function publishChangelog({
  rest,
  config,
  channelId = CHANNELS.announcements,
  entries: provided,
  dryRun = false,
  preview = false,
}) {
  let entries = Array.isArray(provided) ? provided : null;

  if (!entries) {
    const base = config.appUrl;
    if (!base) return { ok: false, skipped: "MAREA_APP_URL sin configurar" };

    const url = `${base}/changelog.json`;
    const response = await fetch(url, { headers: { accept: "application/json" } });
    if (!response.ok) return { ok: false, error: `changelog ${response.status}`, url };

    const data = await response.json().catch(() => null);
    entries = Array.isArray(data?.entries) ? data.entries : [];
  }

  if (!entries.length) return { ok: true, published: 0 };
  if (preview) return { ok: true, preview: entries.slice(0, MAX_EMBEDS).map(toEmbed) };

  const history = await rest
    .call("GET", `/channels/${channelId}/messages?limit=${LOOKBACK}`)
    .catch(() => []);
  const posted = new Set();
  for (const message of history ?? []) {
    for (const embed of message.embeds ?? []) {
      if (typeof embed.title === "string") posted.add(embed.title);
    }
  }

  const pending = entries
    .filter((entry) => typeof entry?.id === "string" && Array.isArray(entry?.changes))
    .filter((entry) => !posted.has(titleOf(entry)))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .slice(0, MAX_EMBEDS);

  if (dryRun) {
    return { ok: true, dryRun: true, posted: [...posted].slice(0, 10), pending: pending.map((entry) => titleOf(entry)) };
  }

  if (!pending.length) return { ok: true, published: 0 };

  await rest.sendMessage(channelId, {
    embeds: pending.map(toEmbed),
    // Los changelogs nunca deben mencionar a nadie por accidente.
    allowed_mentions: { parse: [] },
  });

  return { ok: true, published: pending.length, ids: pending.map((entry) => entry.id) };
}
