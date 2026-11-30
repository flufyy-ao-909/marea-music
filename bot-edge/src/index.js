export { MareaBot } from "./gateway.js";

const INSTANCE = "marea-bot";

const stub = (env) => env.BOT.get(env.BOT.idFromName(INSTANCE));

export default {
  async fetch(request, env) {
    return stub(env).fetch(request);
  },

  /** Cada 5 minutos despierta al objeto: reconecta si se cayó y mantiene la sesión. */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(stub(env).fetch("https://bot/ensure"));
  },
};
