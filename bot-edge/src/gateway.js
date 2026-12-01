import { buildConfig } from "./config.js";
import { createRest } from "./rest.js";
import { createAudit, relative } from "./audit.js";
import { createFeatures } from "./features.js";
import { createFounderCounter } from "./founders.js";

const GATEWAY_URL = "wss://gateway.discord.gg/?v=10&encoding=json";
const INTENTS = 1 | 2 | 512 | 1024 | 32768; // Guilds, GuildMembers, GuildMessages, Reactions, MessageContent
const WATCHDOG_MS = 60_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * Una única instancia por bot: mantiene el WebSocket al gateway de Discord y
 * despacha los eventos a las features. Su estado sobrevive a reinicios del
 * objeto (sesión, seq) para poder reanudar sin perder eventos.
 */
export class MareaBot {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.config = buildConfig(env);
    this.rest = createRest(this.config.token);
    this.audit = createAudit(this.rest, this.config);
    this.cache = { channels: new Map(), staffRoles: new Set(), memberCount: 0 };
    this.features = createFeatures({
      rest: this.rest,
      config: this.config,
      audit: this.audit,
      storage: state.storage,
      cache: this.cache,
    });

    this.founders = createFounderCounter({
      rest: this.rest,
      config: this.config,
      storage: state.storage,
    });

    this.ws = null;
    this.seq = null;
    this.sessionId = null;
    this.resumeUrl = null;
    this.ready = false;
    this.identifiedOnce = false;
    this.heartbeatTimer = null;
    this.acked = true;
    this.reconnectDelay = 2_000;
    this.lastEventAt = 0;
    this.startedAt = Date.now();

    this.state.blockConcurrencyWhile(async () => {
      const saved = (await this.state.storage.get("session")) ?? null;
      if (saved?.sessionId) {
        this.sessionId = saved.sessionId;
        this.seq = saved.seq ?? null;
        this.resumeUrl = saved.resumeUrl ?? null;
      }
      await this.state.storage.setAlarm(Date.now() + WATCHDOG_MS);
      this.connect();
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/ensure") {
      this.connect();
      return Response.json({ ok: true, ready: this.ready, session: Boolean(this.sessionId) });
    }
    if (url.pathname === "/restart" && request.method === "POST") {
      // Los Durable Objects vivos siguen con el código anterior a un deploy;
      // abortar el objeto obliga a recrearlo con la versión nueva.
      console.warn("[marea-bot] Reinicio del objeto pedido tras un deploy.");
      // `abort` es de DurableObjectState; tirarlo obliga a recrear el objeto con
      // el código del último deploy.
      this.state.abort?.("restart requested");
      return Response.json({ ok: true, restarting: true });
    }
    if (url.pathname === "/founders") {
      return Response.json(await this.founders.refresh(url.searchParams.get("force") === "1"));
    }
    if (url.pathname === "/watchdog") {
      return Response.json(
        await this.checkHealth(
          url.searchParams.get("test") === "1",
          url.searchParams.get("simulate") === "down",
        ),
      );
    }
    return Response.json({
      bot: "marea-bot-edge",
      ready: this.ready,
      session: Boolean(this.sessionId),
      ws: this.ws?.readyState ?? null,
      lastEventAt: this.lastEventAt,
      founders: await this.founders.snapshot(),
    });
  }

  /**
   * Salud del bot para el cron: reconecta si hace falta, avisa una sola vez
   * cuando se cae y avisa cuando vuelve. El estado del aviso vive en storage,
   * así que un reinicio del objeto no duplica mensajes.
   */
  async checkHealth(test = false, forceDown = false) {
    const now = Date.now();
    this.connect();

    const wsOpen = this.ws?.readyState === 1;
    const silentFor = this.lastEventAt ? now - this.lastEventAt : 0;
    const healthy = forceDown ? false : Boolean(wsOpen && this.ready && silentFor < 180_000);

    const health = {
      healthy,
      ready: this.ready,
      ws: this.ws?.readyState ?? null,
      session: Boolean(this.sessionId),
      lastEventAt: this.lastEventAt,
      silentForSec: Math.round(silentFor / 1000),
    };

    if (test) {
      const sent = await this.audit.alertTest(health);
      return { ...health, test: true, notified: sent };
    }

    const alert = (await this.state.storage.get("alert")) ?? { open: false, since: 0, lastSentAt: 0 };

    if (healthy) {
      if (alert.open) {
        const minutes = Math.max(1, Math.round((now - (alert.since || now)) / 60_000));
        await this.audit.recovered(minutes);
        await this.state.storage.put("alert", { open: false, since: 0, lastSentAt: 0 });
        return { ...health, recovered: true, downtimeMin: minutes };
      }
      return health;
    }

    // Recién arrancado (deploy, reinicio del objeto): aún no es una caída.
    if (!forceDown && now - this.startedAt < 90_000) {
      return { ...health, warming: true };
    }

    const reason = forceDown
      ? "comprobación simulada"
      : !wsOpen
        ? "la conexión con el gateway está cerrada"
        : !this.ready
          ? "la sesión con Discord no está lista"
          : `el gateway lleva ${Math.round(silentFor / 60_000)} min sin enviar nada`;

    const due = !alert.open || now - (alert.lastSentAt ?? 0) > 30 * 60_000;
    if (due) {
      const sent = await this.audit.down(reason, [
        { name: "Socket", value: String(this.ws?.readyState ?? "?") + " (1 = abierto)", inline: true },
        { name: "Sesión", value: this.sessionId ? "guardada" : "ninguna", inline: true },
        {
          name: "Último evento",
          value: relative(this.lastEventAt),
          inline: true,
        },
      ]);
      await this.state.storage.put("alert", {
        open: true,
        since: alert.open ? alert.since : now,
        lastSentAt: sent ? now : (alert.lastSentAt ?? 0),
      });
      return { ...health, reason, notified: sent };
    }

    return { ...health, reason, notified: false };
  }

  async alarm() {
    this.connect();
    await this.state.storage.setAlarm(Date.now() + WATCHDOG_MS);
  }

  send(payload) {
    try {
      this.ws?.send(JSON.stringify(payload));
    } catch (error) {
      console.warn(`[marea-bot] No se pudo enviar al gateway: ${error.message}`);
    }
  }

  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    if (!this.config.token) {
      console.error("[marea-bot] Falta DISCORD_TOKEN; no se puede conectar.");
      return;
    }

    const url = this.sessionId && this.resumeUrl ? `${this.resumeUrl}/?v=10&encoding=json` : GATEWAY_URL;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      console.log("[marea-bot] Gateway abierto.");
    });

    ws.addEventListener("message", (event) => {
      this.handleRaw(event.data).catch((error) => {
        console.error("[marea-bot] Error procesando un evento:", error?.stack ?? error);
      });
    });

    ws.addEventListener("close", (event) => {
      console.log(`[marea-bot] Gateway cerrado (${event.code}).`);
      this.ready = false;
      this.stopHeartbeat();
      if (this.ws === ws) this.ws = null;
      this.scheduleReconnect();
    });

    ws.addEventListener("error", (event) => {
      console.warn(`[marea-bot] Error del gateway: ${event?.message ?? "desconocido"}`);
    });
  }

  scheduleReconnect() {
    const delay = Math.min(this.reconnectDelay, MAX_RECONNECT_DELAY_MS);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, MAX_RECONNECT_DELAY_MS);
    setTimeout(() => this.connect(), delay);
  }

  startHeartbeat(intervalMs) {
    this.stopHeartbeat();
    const jitter = Math.random() * intervalMs * 0.1;
    this.acked = true;
    this.heartbeatTimer = setInterval(() => {
      if (!this.acked) {
        console.warn("[marea-bot] Heartbeat sin ACK; reconecto.");
        this.ws?.close(4000);
        return;
      }
      this.acked = false;
      this.send({ op: 1, d: this.seq });
    }, Math.max(intervalMs * 0.9 + jitter, 5_000));
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  async persistSession() {
    try {
      await this.state.storage.put("session", {
        sessionId: this.sessionId,
        seq: this.seq,
        resumeUrl: this.resumeUrl,
      });
    } catch {
      // Si falla, la siguiente conexión será un identify nuevo.
    }
  }

  identify() {
    this.send({
      op: 2,
      d: {
        token: this.config.token,
        intents: INTENTS,
        properties: { os: "linux", browser: "marea", device: "marea" },
        presence: {
          since: null,
          status: "online",
          afk: false,
          activities: [{ name: "Marea Music", type: 0 }],
        },
      },
    });
  }

  async handleRaw(raw) {
    let payload;
    try {
      payload = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }

    if (payload.s) this.seq = payload.s;
    this.lastEventAt = Date.now();

    switch (payload.op) {
      case 10:
        this.startHeartbeat(payload.d?.heartbeat_interval ?? 41_250);
        this.acked = true;
        if (this.sessionId) {
          this.send({ op: 6, d: { token: this.config.token, session_id: this.sessionId, seq: this.seq } });
        } else {
          this.identify();
        }
        break;
      case 11:
        this.acked = true;
        break;
      case 1:
        this.send({ op: 1, d: this.seq });
        break;
      case 7:
        this.ws?.close(4001);
        break;
      case 9:
        console.warn("[marea-bot] Sesión inválida; vuelvo a identificarme.");
        this.sessionId = null;
        this.seq = null;
        this.resumeUrl = null;
        await this.state.storage.delete("session");
        this.identify();
        break;
      case 0:
        await this.dispatch(payload.t, payload.d);
        break;
      default:
        break;
    }
  }

  async dispatch(type, data) {
    switch (type) {
      case "READY": {
        this.sessionId = data.session_id;
        this.resumeUrl = data.resume_gateway_url ?? null;
        this.ready = true;
        this.reconnectDelay = 2_000;
        console.log(`[marea-bot] Conectado como ${data.user?.username} (guilds: ${data.guilds?.length ?? 0}).`);
        await this.persistSession();
        if (!this.identifiedOnce) {
          this.identifiedOnce = true;
          await this.features.onReady();
          await this.founders
            .refresh()
            .catch((error) => console.warn(`[marea-bot] Contador de fundadores: ${error?.message ?? error}`));
        }
        break;
      }
      case "RESUMED":
        this.ready = true;
        this.reconnectDelay = 2_000;
        console.log("[marea-bot] Sesión reanudada.");
        break;
      case "MESSAGE_CREATE":
        await this.features.onMessage(data);
        break;
      case "GUILD_MEMBER_ADD":
        await this.features.onMemberAdd(data);
        break;
      case "GUILD_MEMBER_REMOVE":
        await this.features.onMemberRemove(data);
        break;
      case "MESSAGE_REACTION_ADD":
        await this.features.onReactionAdd(data);
        break;
      case "MESSAGE_REACTION_REMOVE":
        await this.features.onReactionRemove(data);
        break;
      default:
        break;
    }

    if (this.seq) await this.persistSession();
  }
}
