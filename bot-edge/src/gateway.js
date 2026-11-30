import { buildConfig } from "./config.js";
import { createRest } from "./rest.js";
import { createAudit } from "./audit.js";
import { createFeatures } from "./features.js";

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
    const path = new URL(request.url).pathname;
    if (path === "/ensure") {
      this.connect();
      return Response.json({ ok: true, ready: this.ready, session: Boolean(this.sessionId) });
    }
    return Response.json({
      bot: "marea-bot-edge",
      ready: this.ready,
      session: Boolean(this.sessionId),
      ws: this.ws?.readyState ?? null,
      lastEventAt: this.lastEventAt,
    });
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
