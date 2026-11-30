import { readFile } from "node:fs/promises";

/**
 * Tras cada deploy de la web, manda el changelog al bot para que lo publique en
 * #announcements. El bot deduplica mirando sus propios mensajes, así que
 * repetir el deploy no duplica el anuncio. Un fallo aquí no rompe el deploy.
 */
const url = process.env.MAREA_BOT_ANNOUNCE_URL ?? "https://marea-bot-edge.flufyy.workers.dev/announce";

try {
  const file = new URL("../public/changelog.json", import.meta.url);
  const { entries } = JSON.parse(await readFile(file, "utf8"));
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ entries }),
  });
  const result = await response.json().catch(() => ({}));
  if (result.published) {
    console.log(`[announce] ${result.published} entrada(s) anunciadas: ${result.ids?.join(", ")}`);
  } else {
    console.log(`[announce] Sin novedades que anunciar (${result.ok ? "al día" : result.error ?? "sin respuesta"}).`);
  }
} catch (error) {
  console.warn(`[announce] No se pudo anunciar el changelog: ${error?.message ?? error}`);
}
