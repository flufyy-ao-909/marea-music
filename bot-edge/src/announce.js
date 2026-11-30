import { CHANNELS } from "./config.js";

/**
 * Publica en #announcements las entradas del changelog web que aún no se han
 * anunciado. El changelog vive en la web (public/changelog.json), así que cada
 * deploy que lo toque se anuncia solo en la siguiente pasada del cron.
 */

const MAX_EMBEDS = 5;
const COLOR = 0xc9dd93;

const bulletList = (changes) => {
  const lines = changes
    .filter((change) => typeof change === "string" && change.trim())
    .map((change) => `• ${change.trim()}`);
  const text = lines.join("\n");
  return text.length > 1024 ? `${text.slice(0, 1020)}…` : text;
};

const toEmbed = (entry) => ({
  title: `${entry.title} · ${entry.date}`.slice(0, 256),
  url: typeof entry.url === "string" && /^https?:\/\//.test(entry.url) ? entry.url : undefined,
  description: typeof entry.summary === "string" ? entry.summary.slice(0, 500) : undefined,
  color: COLOR,
  fields: [{ name: "Qué cambia", value: bulletList(entry.changes) }],
  footer: { text: "Marea Music · notas de la versión" },
});

export async function publishChangelog({ rest, config, storage, channelId = CHANNELS.announcements }) {
  const base = config.appUrl;
  if (!base) return { ok: false, skipped: "MAREA_APP_URL sin configurar" };

  const response = await fetch(`${base}/changelog.json`, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!response.ok) return { ok: false, error: `changelog ${response.status}` };

  const data = await response.json().catch(() => null);
  const entries = Array.isArray(data?.entries) ? data.entries : [];

  const announced = (await storage.get("announced")) ?? [];
  const pending = entries
    .filter((entry) => typeof entry?.id === "string" && Array.isArray(entry?.changes))
    .filter((entry) => !announced.includes(entry.id))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .slice(0, MAX_EMBEDS);

  if (!pending.length) return { ok: true, published: 0 };

  await rest.sendMessage(channelId, {
    embeds: pending.map(toEmbed),
    // Los changelogs nunca deben mencionar a nadie por accidente.
    allowed_mentions: { parse: [] },
  });

  const next = [...announced, ...pending.map((entry) => entry.id)].slice(-50);
  await storage.put("announced", next);

  return { ok: true, published: pending.length, ids: pending.map((entry) => entry.id) };
}
