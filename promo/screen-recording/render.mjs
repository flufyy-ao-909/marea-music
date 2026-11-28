/**
 * Renderiza `index.html` (la grabación de pantalla simulada de Marea) a una
 * secuencia de PNG usando Edge/Chrome headless por CDP, sin dependencias.
 *
 *   node render.mjs <carpeta-de-fotogramas> [ancho] [alto]
 *
 * Después se codifica a MP4 con OpenCV (ver README del proyecto).
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const EDGE =
  process.env.MAREA_BROWSER ||
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const outDir = resolve(process.argv[2] || "frames");
const W = Number(process.argv[3] || 1080);
const H = Number(process.argv[4] || 1920);
const page = new URL("./index.html", import.meta.url).href;
const profile = resolve(outDir, "..", "profile");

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
    "--remote-debugging-port=9333",
    page,
  ],
  { stdio: "ignore" },
);

async function targetUrl() {
  for (let i = 0; i < 120; i++) {
    try {
      const list = await fetch("http://127.0.0.1:9333/json/list").then((r) => r.json());
      const pageTarget = list.find((t) => t.type === "page" && t.url.includes("index.html"));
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

for (let i = 0; i < 200; i++) {
  const { result } = await send("Runtime.evaluate", {
    expression: "!!window.__ready && document.fonts.status === 'loaded'",
    returnByValue: true,
  });
  if (result.value) break;
  await sleep(100);
}

const meta = await send("Runtime.evaluate", {
  expression: "JSON.stringify({ d: window.__duration, f: window.__fps })",
  returnByValue: true,
});
const { d: duration, f: fps } = JSON.parse(meta.result.value);
const total = Math.round((duration / 1000) * fps);
console.log(`Renderizando ${total} fotogramas (${duration} ms a ${fps} fps)…`);

for (let i = 0; i < total; i++) {
  const t = (i / fps) * 1000;
  await send("Runtime.evaluate", { expression: `window.__frame(${t})` });
  const shot = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    fromSurface: true,
    clip: { x: 0, y: 0, width: W, height: H, scale: 1 },
  });
  writeFileSync(`${outDir}/${String(i).padStart(5, "0")}.png`, Buffer.from(shot.data, "base64"));
  if (i % 150 === 0) console.log(`  ${i}/${total}`);
}

console.log("Listo:", outDir);
ws.close();
browser.kill();
process.exit(0);
