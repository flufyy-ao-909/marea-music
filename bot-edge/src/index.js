import { buildConfig } from "./config.js";
import { createRest } from "./rest.js";
import { publishChangelog } from "./announce.js";

export { MareaBot } from "./gateway.js";

const INSTANCE = "marea-bot";
const STAFF_CHANNEL = "1576177716837748757";
const MOD_ROLE = "1576165672181039254";
const UNREACHABLE_ALERT_EVERY_MS = 30 * 60_000;

const stub = (env) => env.BOT.get(env.BOT.idFromName(INSTANCE));

/** Último aviso enviado desde este isolate cuando el propio objeto no responde. */
let lastUnreachableAlertAt = 0;

/**
 * Aviso de última instancia: solo se usa si el Durable Object no contesta,
 * porque entonces no hay storage donde recordar el antirrebote.
 */
async function alertUnreachable(env, reason) {
  if (Date.now() - lastUnreachableAlertAt < UNREACHABLE_ALERT_EVERY_MS) return;
  lastUnreachableAlertAt = Date.now();

  try {
    await createRest(env.DISCORD_TOKEN).sendMessage(STAFF_CHANNEL, {
      content: `<@&${MOD_ROLE}>`,
      embeds: [
        {
          title: "[ALERT] marea_bot no responde",
          description: `El proceso del bot no ha contestado a la comprobación: ${reason}. Revisa \`npx wrangler tail marea-bot-edge\`.`,
          color: 0xff5d5d,
          timestamp: new Date().toISOString(),
          footer: { text: "Marea Music" },
        },
      ],
      allowed_mentions: { roles: [MOD_ROLE] },
    });
  } catch (error) {
    console.error(`[marea-bot] No se pudo avisar de que el bot no responde: ${error?.message ?? error}`);
  }
}

/**
 * Anuncio del changelog. Vive en el worker principal, no en el Durable Object:
 * así cada deploy del bot estrena el código al instante y el aviso no depende
 * de reciclar el objeto.
 */
function announce(env, entries, dryRun = false, preview = false) {
  return publishChangelog({
    rest: createRest(env.DISCORD_TOKEN),
    config: buildConfig(env),
    entries,
    dryRun,
    preview,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/announce") {
      try {
        // El deploy de la web manda aquí su changelog; sin cuerpo, se descarga.
        const payload = await request.json().catch(() => null);
        const entries = Array.isArray(payload?.entries) ? payload.entries : undefined;
        const dryRun = url.searchParams.get("dry") === "1";
        const preview = url.searchParams.get("preview") === "1";
        return Response.json(await announce(env, entries, dryRun, preview));
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error) }, { status: 500 });
      }
    }
    return stub(env).fetch(request);
  },

  /**
   * Cada 5 minutos: comprobar que el bot sigue conectado (el objeto reconecta y
   * avisa al staff si no) y mantenerlo despierto. El changelog lo anuncia el
   * propio deploy de la web, que manda las entradas a `/announce`.
   */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        try {
          const response = await stub(env).fetch("https://bot/watchdog", {
            signal: AbortSignal.timeout(10_000),
          });
          if (!response.ok) {
            await alertUnreachable(env, `respuesta HTTP ${response.status}`);
            return;
          }
          const health = await response.json();
          if (!health.healthy) {
            console.warn(`[marea-bot] Comprobación: caído (${health.warming ? "arrancando" : health.reason})`);
          }
        } catch (error) {
          const reason = error?.name === "TimeoutError" ? "sin respuesta en 10 s" : String(error?.message ?? error);
          await alertUnreachable(env, reason);
        }

        // Contador de plazas de Fundador: se refresca solo (el objeto lleva su
        // propio antirrebote, así que llamarlo cada 5 min no edita de más).
        try {
          const response = await stub(env).fetch("https://bot/founders", {
            signal: AbortSignal.timeout(15_000),
          });
          const result = await response.json().catch(() => null);
          if (result && result.ok === false) {
            console.warn(`[marea-bot] Contador de fundadores sin actualizar: ${result.reason}`);
          }
        } catch (error) {
          console.warn(`[marea-bot] Contador de fundadores: ${error?.message ?? error}`);
        }
      })(),
    );
  },
};
