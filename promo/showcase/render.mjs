/**
 * Renderiza el video showcase 1920×1080 (`promo/showcase/index.html`) a una
 * secuencia de JPEG usando Edge/Chrome headless por CDP, sin dependencias.
 *
 *   node promo/showcase/render.mjs <carpeta-de-fotogramas>
 *
 * Después se codifica a MP4 con `promo/tiktok/encode.py`.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

const EDGE =
  process.env.MAREA_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const here = resolve(fileURLToPath(new URL(".", import.meta.url)));
const projectRoot = resolve(here, "..", "..");
const outDir = resolve(process.argv[2] || join(tmpdir(), "marea-showcase"));
const profile = join(tmpdir(), `marea-showcase-profile-${Date.now()}`);
const W = 1920;
const H = 1080;
const DEBUG_PORT = 9361;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const file = resolve(projectRoot, rel);
    if (file !== projectRoot && !file.startsWith(projectRoot + sep)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    if (!existsSync(file)) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(500).end("error");
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;
const __lang = process.env.MAREA_LANG || "";
const __indexFile = __lang ? `index.${__lang}.html` : "index.html";
const pageUrl = `http://127.0.0.1:${port}/promo/showcase/${__indexFile}`;

rmSync(profile, { recursive: true, force: true });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(profile, { recursive: true });

const browser = spawn(
  EDGE,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--no-first-run",
    "--disable-extensions",
    "--disable-sync",
    "--mute-audio",
    "--force-device-scale-factor=1",
    `--window-size=${W},${H}`,
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${DEBUG_PORT}`,
    pageUrl,
  ],
  { stdio: "ignore" },
);

async function targetUrl() {
  for (let i = 0; i < 160; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json());
      const pageTarget = list.find(
        (t) => t.type === "page" && t.url.includes("/promo/showcase/index"),
      );
      if (pageTarget?.webSocketDebuggerUrl) return pageTarget.webSocketDebuggerUrl;
    } catch {
      /* todavía arrancando */
    }
    await sleep(250);
  }
  throw new Error("No se pudo conectar al navegador");
}

const ws = new WebSocket(await targetUrl());
await new Promise((ok, bad) => {
  ws.onopen = ok;
  ws.onerror = bad;
});

let seq = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { ok, bad } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? bad(new Error(JSON.stringify(msg.error))) : ok(msg.result);
  }
};
const send = (method, params = {}) =>
  new Promise((ok, bad) => {
    const id = ++seq;
    pending.set(id, { ok, bad });
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: W,
  height: H,
  deviceScaleFactor: 1,
  mobile: false,
});

let ready = false;
for (let i = 0; i < 240; i++) {
  const { result } = await send("Runtime.evaluate", {
    expression: "Boolean(window.__ready && document.fonts.status === 'loaded')",
    returnByValue: true,
  });
  if (result.value) {
    ready = true;
    break;
  }
  await sleep(100);
}
if (!ready) throw new Error("La página no terminó de cargar");

const meta = await send("Runtime.evaluate", {
  expression: "JSON.stringify({ d: window.__duration, f: window.__fps })",
  returnByValue: true,
});
const { d: duration, f: fps } = JSON.parse(meta.result.value);

async function capture(name) {
  const shot = await send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 95,
    captureBeyondViewport: false,
    fromSurface: true,
    clip: { x: 0, y: 0, width: W, height: H, scale: 1 },
  });
  writeFileSync(join(outDir, name), Buffer.from(shot.data, "base64"));
}

if (process.env.PREVIEW_TIMES) {
  for (const s of process.env.PREVIEW_TIMES.split(",")) {
    const t = Number(s);
    await send("Runtime.evaluate", { expression: `window.__frame(${t})` });
    await capture(`p_${String(t).padStart(5, "0")}.jpg`);
  }
  console.log("Preview listo:", outDir);
} else {
  const total = Math.round((duration / 1000) * fps);
  console.log(`Showcase: ${duration} ms, ${total} fotogramas a ${fps} fps`);
  for (let i = 0; i < total; i++) {
    const t = (i / fps) * 1000;
    await send("Runtime.evaluate", { expression: `window.__frame(${t})` });
    await capture(`${String(i).padStart(5, "0")}.jpg`);
    if (i % 150 === 0) console.log(`  ${i}/${total}`);
  }
  console.log("Listo:", outDir);
}
ws.close();
browser.kill();
server.close();
browser.on("exit", () => {
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* Windows can keep the profile locked for a moment */
  }
});
setTimeout(() => {
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  process.exit(0);
}, 800);
