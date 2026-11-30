import { createRest } from "./rest.js";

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

export default {
  async fetch(request, env) {
    return stub(env).fetch(request);
  },

  /**
   * Cada 5 minutos: comprobar que el bot sigue conectado (el objeto reconecta y
   * avisa al staff si no) y mantenerlo despierto.
   */
  async scheduled(_event, env, ctx) {
    // Cada deploy de la web publica su changelog: el bot lo anuncia solo.
    ctx.waitUntil(
      (async () => {
        try {
          const response = await stub(env).fetch("https://bot/announce", {
            method: "POST",
            signal: AbortSignal.timeout(15_000),
          });
          const result = await response.json();
          if (result?.published) {
            console.log(`[marea-bot] Anunciadas ${result.published} entrada(s): ${result.ids?.join(", ")}`);
          }
        } catch (error) {
          console.warn(`[marea-bot] No se pudo anunciar el changelog: ${error?.message ?? error}`);
        }
      })(),
    );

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
      })(),
    );
  },
};
