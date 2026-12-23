// Audio that the Cloudflare browser fetched is kept by the Worker so phones can
// stream it from Marea itself. The googlevideo URL belongs to the browser's
// address and expires within hours; the stored copy belongs to nobody and does
// not.
//
// R2 is used when the AUDIO_BUCKET binding exists (the target). Until the
// account enables R2, Workers KV (binding AUDIO_KV) holds the same bytes: one
// AAC song fits well under its 25 MiB value limit.
//
// Songs can be stored either as one full blob (the legacy shape, and the shape
// the home fetcher still uploads) or as fixed-size parts written one at a time
// while the browser downloads them. The part shape lets playback start after
// the first part and lets the next song download while the current one plays.
const KEY_PREFIX = "audio/";
export const STORED_AUDIO_TYPE = "audio/mp4";
export const AUDIO_PART_SIZE = 512 * 1024;
const MEMORY_LIMIT = 4;
const META_FRESH_MS = 35_000;

interface R2Object {
  size: number;
  httpMetadata?: { contentType?: string };
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

interface R2Bucket {
  head(key: string): Promise<R2Object | null>;
  get(key: string): Promise<R2Object | null>;
  put(
    key: string,
    value: ArrayBuffer | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
}

interface KvNamespace {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  get(key: string, type: "text"): Promise<string | null>;
  getWithMetadata(
    key: string,
    options: { type: "stream" },
  ): Promise<{ value: ReadableStream | null; metadata: Record<string, unknown> | null }>;
  put(
    key: string,
    value: ArrayBuffer | string,
    options?: { metadata?: Record<string, unknown> },
  ): Promise<void>;
}

interface AudioBindings {
  r2: R2Bucket | null;
  kv: KvNamespace | null;
}

// The bindings only exist on Workers; `vite dev` has no storage at all.
async function bindings(): Promise<AudioBindings> {
  const specifier = "cloudflare:workers";
  try {
    const mod = (await import(/* @vite-ignore */ specifier)) as {
      env?: Record<string, unknown>;
    };
    const env = mod.env ?? {};
    return {
      r2: (env["AUDIO_BUCKET"] as R2Bucket | undefined) ?? null,
      kv: (env["AUDIO_KV"] as KvNamespace | undefined) ?? null,
    };
  } catch {
    return { r2: null, kv: null };
  }
}

const memory = new Map<string, ArrayBuffer>();

interface Box {
  type: string;
  start: number;
  end: number;
}

function boxesIn(view: DataView, length: number, parent: Box): Box[] {
  const boxes: Box[] = [];
  for (let at = parent.start; at + 8 <= parent.end;) {
    const size = view.getUint32(at);
    if (size < 8) break;
    const type = String.fromCharCode(
      view.getUint8(at + 4),
      view.getUint8(at + 5),
      view.getUint8(at + 6),
      view.getUint8(at + 7),
    );
    boxes.push({ type, start: at + 8, end: Math.min(at + size, parent.end) });
    at += size;
  }
  return boxes;
}

// YouTube's fragmented m4a states the track length twice: once in its track
// header (`mdhd`) and once in its fragments. Safari and iOS add the two, so the
// song reads twice as long and the player keeps running through silence after
// it ends. Clearing `mdhd` leaves the fragments' length and every offset as
// they were; Chrome and Firefox keep reading the right length.
function clearFragmentedTrackLength(bytes: ArrayBuffer): ArrayBuffer {
  if (bytes.byteLength < 16) return bytes;
  const view = new DataView(bytes);
  const find = (parent: Box | undefined, type: string) =>
    parent ? boxesIn(view, bytes.byteLength, parent).find((box) => box.type === type) : undefined;
  const file: Box = { type: "", start: 0, end: bytes.byteLength };
  const moov = find(file, "moov");
  const mdhd = find(find(find(moov, "trak"), "mdia"), "mdhd");
  if (!mdhd || !find(moov, "mvex")) return bytes;
  const version = view.getUint8(mdhd.start);
  const offset = mdhd.start + (version === 1 ? 24 : 16);
  const width = version === 1 ? 8 : 4;
  if (offset + width > mdhd.end) return bytes;
  for (let i = 0; i < width; i += 1) view.setUint8(offset + i, 0);
  return bytes;
}

export function audioKey(videoId: string): string {
  return `${KEY_PREFIX}${videoId}.m4a`;
}

function metaKey(videoId: string): string {
  return `${KEY_PREFIX}${videoId}.meta`;
}

function partKey(videoId: string, index: number): string {
  return `${KEY_PREFIX}${videoId}.m4a.p${String(index).padStart(5, "0")}`;
}

export async function audioStorageAvailable(): Promise<boolean> {
  const { r2, kv } = await bindings();
  return Boolean(r2 || kv);
}

function remember(key: string, bytes: ArrayBuffer) {
  if (memory.has(key)) memory.delete(key);
  memory.set(key, bytes);
  while (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (!oldest) break;
    memory.delete(oldest);
  }
}

// Returns the stored size of a full blob, or null when the track has not been
// ingested as one.
async function fullBlobSize(videoId: string): Promise<number | null> {
  const key = audioKey(videoId);
  const cached = memory.get(key);
  if (cached) return cached.byteLength;
  const { r2, kv } = await bindings();
  if (r2) {
    const object = await r2.head(key);
    return object ? object.size : null;
  }
  if (kv) {
    const entry = await kv.getWithMetadata(key, { type: "stream" });
    if (!entry.value) return null;
    void entry.value.cancel().catch(() => undefined);
    const size = Number(entry.metadata?.["size"]);
    return Number.isFinite(size) && size > 0 ? size : 0;
  }
  return null;
}

interface PartsMeta {
  total: number;
  received: number;
  complete: boolean;
  updated: number;
}

async function readMeta(videoId: string): Promise<PartsMeta | null> {
  const key = metaKey(videoId);
  const { r2, kv } = await bindings();
  let text: string | null = null;
  if (r2) {
    const object = await r2.get(key);
    text = object ? await object.text() : null;
  } else if (kv) {
    text = await kv.get(key, "text");
  }
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as Partial<PartsMeta>;
    const total = Number(parsed.total);
    const received = Number(parsed.received);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(received)) return null;
    return {
      total,
      received: Math.min(Math.max(0, received), total),
      complete: Boolean(parsed.complete),
      updated: Number(parsed.updated) || 0,
    };
  } catch {
    return null;
  }
}

async function writeMeta(videoId: string, meta: PartsMeta): Promise<void> {
  const { r2, kv } = await bindings();
  const text = JSON.stringify(meta);
  if (r2) {
    await r2.put(metaKey(videoId), text);
  } else if (kv) {
    await kv.put(metaKey(videoId), text);
  } else {
    throw new Error("No audio storage binding.");
  }
}

export interface StoredAudioInfo {
  total: number;
  available: number;
  complete: boolean;
  updated: number;
  chunked: boolean;
}

// Returns the status of a stored song, whether it is a full blob or a set of
// parts. A partial download that stopped making progress (stale meta) is
// reported as null so the caller re-downloads it.
export async function audioInfo(videoId: string): Promise<StoredAudioInfo | null> {
  const size = await fullBlobSize(videoId);
  if (size !== null) {
    if (size <= 0) return null;
    return { total: size, available: size, complete: true, updated: 0, chunked: false };
  }
  const meta = await readMeta(videoId);
  if (!meta) return null;
  const available = meta.complete ? meta.total : Math.min(meta.received, meta.total);
  return {
    total: meta.total,
    available,
    complete: meta.complete || available >= meta.total,
    updated: meta.updated,
    chunked: true,
  };
}

export function isStoredAudioFresh(info: StoredAudioInfo): boolean {
  return info.complete || Date.now() - info.updated <= META_FRESH_MS;
}

// Returns the stored size, or null when the track has not been ingested yet.
export async function hasStoredAudio(videoId: string): Promise<number | null> {
  const info = await audioInfo(videoId);
  if (!info) return null;
  if (!info.complete && Date.now() - info.updated > META_FRESH_MS) return null;
  return info.total;
}

// Reads a full blob, applying the Safari duration fix once.
export async function readStoredAudio(videoId: string): Promise<ArrayBuffer | null> {
  const key = audioKey(videoId);
  const cached = memory.get(key);
  if (cached) return cached;
  const { r2, kv } = await bindings();
  let bytes: ArrayBuffer | null = null;
  if (r2) {
    const object = await r2.get(key);
    bytes = object ? await object.arrayBuffer() : null;
  } else if (kv) {
    bytes = await kv.get(key, "arrayBuffer");
  }
  if (!bytes) return null;
  clearFragmentedTrackLength(bytes);
  remember(key, bytes);
  return bytes;
}

// Stores a full blob at once (legacy and home-fetcher path).
export async function writeStoredAudio(videoId: string, bytes: ArrayBuffer): Promise<void> {
  const { r2, kv } = await bindings();
  if (r2) {
    await r2.put(audioKey(videoId), bytes, {
      httpMetadata: { contentType: STORED_AUDIO_TYPE },
    });
  } else if (kv) {
    await kv.put(audioKey(videoId), bytes, { metadata: { size: bytes.byteLength } });
  } else {
    throw new Error("No audio storage binding.");
  }
  remember(audioKey(videoId), bytes);
}

// Appends one part of a song and updates the manifest.
export async function writeAudioPart(
  videoId: string,
  index: number,
  total: number,
  bytes: ArrayBuffer,
): Promise<{ received: number; total: number; complete: boolean }> {
  if (index === 0 && bytes.byteLength > 0) clearFragmentedTrackLength(bytes);
  const { r2, kv } = await bindings();
  const key = partKey(videoId, index);
  if (r2) {
    await r2.put(key, bytes);
  } else if (kv) {
    await kv.put(key, bytes, { metadata: { size: bytes.byteLength } });
  } else {
    throw new Error("No audio storage binding.");
  }
  const prev = await readMeta(videoId).catch(() => null);
  const end = index * AUDIO_PART_SIZE + bytes.byteLength;
  const received = Math.max(prev?.received ?? 0, end);
  const knownTotal = total > 0 ? total : (prev?.total ?? 0);
  const finalTotal = Math.max(knownTotal, received);
  const complete = Boolean(prev?.complete) || (knownTotal > 0 && received >= finalTotal);
  const next: PartsMeta = { total: finalTotal, received, complete, updated: Date.now() };
  await writeMeta(videoId, next);
  return { received: next.received, total: next.total, complete: next.complete };
}

// Reads a contiguous byte range from a chunked song, waiting briefly for any
// part that is not visible yet. Returns the bytes actually read and the last
// byte offset included.
export async function readAudioRange(
  videoId: string,
  start: number,
  end: number,
  chunked: boolean,
): Promise<{ bytes: ArrayBuffer; end: number } | null> {
  if (!chunked) {
    const full = await readStoredAudio(videoId);
    if (!full) return null;
    const last = Math.min(end, full.byteLength - 1);
    if (start > last) return null;
    return { bytes: full.slice(start, last + 1), end: last };
  }
  const { r2, kv } = await bindings();
  const firstPart = Math.floor(start / AUDIO_PART_SIZE);
  const lastPart = Math.floor(end / AUDIO_PART_SIZE);
  const pieces: Uint8Array[] = [];
  let at = start;
  let reached = start - 1;
  for (let index = firstPart; index <= lastPart; index += 1) {
    const bytes = await readPartWithRetry(videoId, index, r2, kv);
    if (!bytes) break;
    const partStart = index * AUDIO_PART_SIZE;
    const from = Math.max(0, at - partStart);
    const to = Math.min(bytes.byteLength - 1, end - partStart);
    if (to < from) break;
    pieces.push(new Uint8Array(bytes.slice(from, to + 1)));
    at = partStart + to + 1;
    reached = at - 1;
  }
  if (!pieces.length || reached < start) return null;
  const out = new Uint8Array(reached - start + 1);
  let offset = 0;
  for (const piece of pieces) {
    out.set(piece, offset);
    offset += piece.byteLength;
  }
  return { bytes: out.buffer, end: reached };
}

async function readPartWithRetry(
  videoId: string,
  index: number,
  r2: R2Bucket | null,
  kv: KvNamespace | null,
): Promise<ArrayBuffer | null> {
  const key = partKey(videoId, index);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (r2) {
      const object = await r2.get(key);
      if (object) return object.arrayBuffer();
    } else if (kv) {
      const bytes = await kv.get(key, "arrayBuffer");
      if (bytes) return bytes;
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return null;
}
