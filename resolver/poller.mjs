// Marea home fetcher.
//
// Runs next to the resolver on the home connection. Long-polls the broker
// (resolver/broker) for song requests, resolves the AAC audio with yt-dlp from
// this address (YouTube does not bot-check it) and uploads the bytes to the
// Worker's /api/ingest. From then on the song is stored and every phone plays
// it from Marea itself, so no tunnel, no public port and no URL changes.
//
// Env: BROKER_URL, BROKER_TOKEN,
//      WORKER_URL, INGEST_TOKEN,
//      YTDLP_BIN (default yt-dlp), YTDLP_PREFIX (e.g. "-m yt_dlp" on Windows)
import { execFile } from "node:child_process";

const BROKER_URL = (process.env["BROKER_URL"] ?? "").trim().replace(/\/+$/, "");
const BROKER_TOKEN = (process.env["BROKER_TOKEN"] ?? "").trim();
const WORKER_URL = (process.env["WORKER_URL"] ?? "https://marea.flufyy.workers.dev")
  .trim()
  .replace(/\/+$/, "");
const INGEST_TOKEN = (process.env["INGEST_TOKEN"] ?? "").trim();
const YTDLP = process.env["YTDLP_BIN"] ?? "yt-dlp";
const YTDLP_PREFIX = (process.env["YTDLP_PREFIX"] ?? "").split(/\s+/).filter(Boolean);

const ID = /^[A-Za-z0-9_-]{11}$/;
const FORMAT = "140/139/bestaudio[ext=m4a]/bestaudio";
const RESOLVE_TIMEOUT_MS = 25_000;
const CHUNK = 256 * 1024;
const MAX_BYTES = 20 * 1024 * 1024;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(...args) {
  console.log(new Date().toISOString(), "[poller]", ...args);
}

function resolveUrl(videoId) {
  const args = [
    ...YTDLP_PREFIX,
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "-f",
    FORMAT,
    "-g",
    `https://www.youtube.com/watch?v=${videoId}`,
  ];
  return new Promise((resolve, reject) => {
    execFile(YTDLP, args, { timeout: RESOLVE_TIMEOUT_MS, maxBuffer: 1 << 20 }, (error, stdout) => {
      if (error) {
        reject(new Error(`yt-dlp: ${error.message.slice(0, 200)}`));
        return;
      }
      const url = stdout
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.startsWith("https://"));
      if (url) resolve(url);
      else reject(new Error("yt-dlp returned no URL"));
    });
  });
}

async function fetchChunk(url, range) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { range, "user-agent": UA, accept: "*/*" },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok || response.status === 206) return response;
      if (response.status !== 403 && response.status !== 410 && response.status < 500) {
        throw new Error(`googlevideo ${response.status}`);
      }
      await response.arrayBuffer().catch(() => undefined);
    } catch (error) {
      if (attempt === 3) throw error;
    }
    await sleep(300 * (attempt + 1));
  }
  throw new Error("googlevideo unreachable");
}

const PART_SIZE = 512 * 1024;

function concat(chunks, length) {
  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

async function upload(videoId, bytes) {
  const response = await fetch(`${WORKER_URL}/api/ingest?id=${encodeURIComponent(videoId)}`, {
    method: "POST",
    headers: { "content-type": "audio/mp4", "x-marea-token": INGEST_TOKEN },
    body: bytes,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`ingest ${response.status} ${text.slice(0, 120)}`);
  }
}

async function uploadPart(videoId, index, total, bytes) {
  const url = `${WORKER_URL}/api/ingest?id=${encodeURIComponent(videoId)}&part=${index}&total=${total}`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/octet-stream", "x-marea-token": INGEST_TOKEN },
        body: bytes,
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) return true;
      await response.arrayBuffer().catch(() => undefined);
    } catch {
      // Network hiccup while sending a part: try again.
    }
    await sleep(250 * (attempt + 1));
  }
  return false;
}

// Downloads the audio and uploads it in 512 KiB parts as they arrive. The
// Worker can then serve the first part while the rest is still downloading,
// so a new song starts playing in seconds instead of after the whole file.
// If a part upload keeps failing, the complete file is sent at the end.
async function downloadAndStore(videoId, url) {
  const chunks = [];
  let collected = 0;
  let total = 0;
  let offset = 0;
  let queue = [];
  let queued = 0;
  let partIndex = 0;
  let partsOk = true;

  const enqueue = (chunk) => {
    queue.push(chunk);
    queued += chunk.byteLength;
  };
  const take = (size) => {
    const out = new Uint8Array(size);
    let at = 0;
    while (at < size) {
      const head = queue[0];
      const need = size - at;
      if (head.byteLength <= need) {
        out.set(head, at);
        at += head.byteLength;
        queue.shift();
      } else {
        out.set(head.subarray(0, need), at);
        queue[0] = head.subarray(need);
        at += need;
      }
    }
    queued -= size;
    return out;
  };

  for (let round = 0; round < 100; round += 1) {
    const end = total > 0 ? Math.min(offset + CHUNK - 1, total - 1) : offset + CHUNK - 1;
    const response = await fetchChunk(url, `bytes=${offset}-${end}`);
    const contentRange = response.headers.get("content-range");
    // Content-Range is `bytes start-end/total`; without the total the loop
    // kept asking past the end of the file.
    const size = contentRange ? /\/(\d+)$/.exec(contentRange)?.[1] : undefined;
    if (size) total = Number(size) || total;
    const chunk = new Uint8Array(await response.arrayBuffer());
    if (!chunk.byteLength) break;
    if (response.status === 200) {
      // googlevideo ignored the Range and sent the whole file: it replaces the
      // chunks already read instead of being appended after them.
      chunks.length = 0;
      chunks.push(chunk);
      collected = chunk.byteLength;
      offset = chunk.byteLength;
      total = offset;
      queue = [];
      queued = 0;
      partIndex = 0;
      partsOk = false;
      break;
    }
    chunks.push(chunk);
    collected += chunk.byteLength;
    offset += chunk.byteLength;
    if (offset > MAX_BYTES) throw new Error("audio too large");
    enqueue(chunk);
    if (total > 0 && partsOk && queued >= PART_SIZE) {
      while (queued >= PART_SIZE) {
        const piece = take(PART_SIZE);
        const ok = await uploadPart(videoId, partIndex, total, piece);
        if (!ok) {
          partsOk = false;
          break;
        }
        partIndex += 1;
      }
    }
    if (total > 0 && offset >= total) break;
    if (total === 0 && chunk.byteLength < CHUNK) break;
  }
  if (!offset) throw new Error("empty audio");
  if (total > 0 && offset < total) throw new Error(`incomplete audio (${offset}/${total})`);

  if (partsOk && total > 0 && queued > 0) {
    const tail = take(queued);
    if (!(await uploadPart(videoId, partIndex, total, tail))) partsOk = false;
  }
  if (!partsOk) {
    await upload(videoId, concat(chunks, collected));
  }
  return collected;
}

async function processJob(job) {
  const videoId = String(job?.id ?? "");
  if (!ID.test(videoId)) throw new Error("invalid job id");
  const started = Date.now();
  const url = await resolveUrl(videoId);
  const bytes = await downloadAndStore(videoId, url);
  log("stored", videoId, bytes, `${Date.now() - started}ms`);
}

async function reportDone(videoId, ok) {
  await fetch(`${BROKER_URL}/done`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-resolver-token": BROKER_TOKEN },
    body: JSON.stringify({ id: videoId, ok }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}

async function main() {
  if (!BROKER_URL || !BROKER_TOKEN || !INGEST_TOKEN) {
    console.error("[poller] falta BROKER_URL, BROKER_TOKEN o INGEST_TOKEN en el entorno");
    process.exit(1);
  }
  log("waiting for jobs at", BROKER_URL);
  for (;;) {
    try {
      const response = await fetch(`${BROKER_URL}/job?wait=20`, {
        headers: { "x-resolver-token": BROKER_TOKEN },
        signal: AbortSignal.timeout(35_000),
      });
      if (response.status === 401) {
        log("broker rejected the token");
        await sleep(10_000);
        continue;
      }
      if (!response.ok) {
        await sleep(3_000);
        continue;
      }
      const body = await response.json();
      const job = body?.job;
      if (!job?.id) continue;
      let ok = false;
      try {
        await processJob(job);
        ok = true;
      } catch (error) {
        log("failed", job.id, error instanceof Error ? error.message : String(error));
      }
      await reportDone(String(job.id), ok);
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") continue;
      log("loop error", error instanceof Error ? error.message : String(error));
      await sleep(2_000);
    }
  }
}

void main();
