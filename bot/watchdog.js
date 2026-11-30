/**
 * Vigilante del bot de Marea.
 *
 * Pensado para ejecutarse desde el Programador de tareas de Windows cada
 * pocos minutos: comprueba que hay un bot vivo y conectado y, si no, lo
 * arranca en segundo plano (sin ventana) y se marcha. No se queda como
 * supervisor: la propia tarea programada es el supervisor, así que nada de
 * lo que pase aquí puede dejar el bot sin quien lo vigile.
 *
 * Criterios:
 *  - Sin lock, o con un PID que ya no existe -> arrancar.
 *  - Latido (`.marea-bot.heartbeat`) con más de STALE_MS -> proceso colgado:
 *    se mata y se arranca otro.
 *  - Latido vivo pero el bot lleva DOWN_LIMIT_MS sin estar conectado al
 *    gateway -> se mata y se arranca otro.
 *  - Todo correcto -> no hace nada (una segunda instancia nunca arranca).
 */
import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const LOCK_PATH = join(DIR, ".marea-bot.lock");
const HEARTBEAT_PATH = join(DIR, ".marea-bot.heartbeat");
const LOG_PATH = join(DIR, "bot.log");
const LOG_MAX_BYTES = 5 * 1024 * 1024;

/** Un latido más viejo que esto significa que el proceso ya no responde. */
const STALE_MS = 120_000;
/** Margen para que un arranque recién lanzado escriba su primer latido. */
const START_GRACE_MS = 180_000;
/** Sin conexión al gateway durante este tiempo, se considera caído. */
const DOWN_LIMIT_MS = 10 * 60_000;

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  process.stdout.write(line);
  try {
    if (existsSync(LOG_PATH) && statSync(LOG_PATH).size > LOG_MAX_BYTES) {
      renameSync(LOG_PATH, `${LOG_PATH}.1`);
    }
    appendFileSync(LOG_PATH, line);
  } catch {
    // El log es una comodidad: si falla, el vigilante sigue funcionando.
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function isAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

/** Sin dependencias: solo PowerShell, y únicamente para no matar un PID ajeno. */
function commandLineOf(pid) {
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`],
    { encoding: "utf8", windowsHide: true, timeout: 15_000 },
  );
  return result.stdout?.trim() ?? "";
}

function killBot(pid, reason) {
  const commandLine = commandLineOf(pid);
  if (!commandLine.includes("index.js")) {
    log(`PID ${pid} ya no es el bot (${reason}); no lo mato, solo limpio el estado.`);
    return;
  }
  log(`Deteniendo PID ${pid} (${reason}).`);
  spawnSync("taskkill", ["/PID", String(pid), "/F", "/T"], { windowsHide: true, timeout: 15_000 });
}

function clearState() {
  for (const path of [LOCK_PATH, HEARTBEAT_PATH]) {
    try {
      unlinkSync(path);
    } catch {
      // No estaba; nada que limpiar.
    }
  }
}

function startBot() {
  log("Arrancando marea-bot en segundo plano.");
  // El hijo hereda el descriptor: su salida queda en bot.log aunque el
  // vigilante termine, y sin ventana de consola.
  const fd = openSync(LOG_PATH, "a");
  const child = spawn(process.execPath, ["index.js"], {
    cwd: DIR,
    detached: true,
    windowsHide: true,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  child.unref();
}

function main() {
  const lock = readJson(LOCK_PATH);
  const beat = readJson(HEARTBEAT_PATH);

  if (!lock?.pid || !isAlive(lock.pid)) {
    if (lock) log(`Lock huérfano (PID ${lock.pid}); lo reemplazo.`);
    clearState();
    startBot();
    return;
  }

  const pid = lock.pid;
  const now = Date.now();
  const startedAt = Date.parse(lock.startedAt ?? "") || now;
  const beatAt = beat?.pid === pid ? Number(beat.at) || 0 : 0;

  if (!beatAt && now - startedAt < START_GRACE_MS) {
    log(`PID ${pid} arrancando; espero su primer latido.`);
    return;
  }

  if (beatAt && now - beatAt > STALE_MS) {
    killBot(pid, `sin latido desde hace ${Math.round((now - beatAt) / 1000)} s`);
    clearState();
    startBot();
    return;
  }

  const readyAt = Number(beat?.readyAt) || startedAt;
  if (now - readyAt > DOWN_LIMIT_MS) {
    killBot(pid, `sin conexión al gateway desde hace ${Math.round((now - readyAt) / 60_000)} min`);
    clearState();
    startBot();
    return;
  }

  log(`PID ${pid} sano (ws=${beat?.ws ?? "?"}, latido hace ${Math.round((now - beatAt) / 1000)} s).`);
}

main();
