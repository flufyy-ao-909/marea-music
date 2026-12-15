// Marea resolver broker.
//
// The Worker cannot reach a home connection and free tunnels expire, so the
// home resolver (poller.mjs) connects outward to this broker instead. A Durable
// Object keeps the tiny job queue and the completion flags:
//
//   GET  /job?wait=20   (home resolver)  long-poll: gets { id } or null
//   POST /enqueue       (main Worker)    { id } -> waits for the home upload, { done }
//   POST /done          (home resolver)  { id, ok }
//   GET  /health
//
// Auth: AUTH_TOKEN, sent as `x-resolver-token`.
import { DurableObject } from "cloudflare:workers";

const ID = /^[A-Za-z0-9_-]{11}$/;
const JOB_MS = 28_000;
const HEARTBEAT_MS = 45_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function authorized(request, env) {
  const expected = String(env.AUTH_TOKEN ?? "").trim();
  if (!expected) return false;
  const got = request.headers.get("x-resolver-token") ?? "";
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i += 1) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export class ResolverQueue extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const storage = this.ctx.storage;

    if (url.pathname === "/job") {
      const wait = Math.min(Math.max(Number(url.searchParams.get("wait") ?? 20) || 20, 1), 25);
      await storage.put("heartbeat", Date.now());
      const deadline = Date.now() + wait * 1000;
      for (;;) {
        const jobs = await storage.list({ prefix: "job:", limit: 1 });
        const first = jobs.entries().next().value;
        if (first) {
          const [key] = first;
          await storage.delete(key);
          return Response.json({ ok: true, job: { id: key.slice(4) } });
        }
        if (Date.now() >= deadline) return Response.json({ ok: true, job: null });
        await sleep(350);
      }
    }

    if (url.pathname === "/enqueue" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const id = String(body?.id ?? "");
      if (!ID.test(id)) return Response.json({ ok: false, error: "bad_id" }, { status: 400 });
      const hb = Number(await storage.get("heartbeat"));
      if (!Number.isFinite(hb) || Date.now() - hb > HEARTBEAT_MS) {
        return Response.json({ ok: false, offline: true, done: false });
      }
      await storage.delete(`done:${id}`).catch(() => undefined);
      await storage.put(`job:${id}`, Date.now());
      const deadline = Date.now() + JOB_MS;
      while (Date.now() < deadline) {
        const done = await storage.get(`done:${id}`);
        if (done !== undefined) {
          await storage.delete(`done:${id}`).catch(() => undefined);
          const ok = done === "1" || done === 1 || done === true;
          return Response.json({ ok, done: ok });
        }
        await sleep(400);
      }
      await storage.delete(`job:${id}`).catch(() => undefined);
      return Response.json({ ok: false, done: false, timeout: true });
    }

    if (url.pathname === "/done" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const id = String(body?.id ?? "");
      const ok = body?.ok !== false;
      if (ID.test(id)) await storage.put(`done:${id}`, ok ? "1" : "0");
      return Response.json({ ok: true });
    }

    return new Response("not found", { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    if (!authorized(request, env)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({ ok: true });
    if (url.pathname === "/job" || url.pathname === "/enqueue" || url.pathname === "/done") {
      const stub = env.QUEUE.get(env.QUEUE.idFromName("default"));
      return stub.fetch(request);
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  },
};
