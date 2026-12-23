// Audio that the Cloudflare browser fetched is kept by the Worker so phones can
// stream it from Marea itself. The googlevideo URL belongs to the browser's
// address and expires within hours; the stored copy belongs to nobody and does
// not.
//
// R2 is used when the AUDIO_BUCKET binding exists (the target). Until the
// account enables R2, Workers KV (binding AUDIO_KV) holds the same bytes: one
// AAC song fits well under its 25 MiB value limit.
const KEY_PREFIX = "audio/";
export const STORED_AUDIO_TYPE = "audio/mp4";
const MEMORY_LIMIT = 4;

interface R2Object {
  size: number;
  httpMetadata?: { contentType?: string };
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface R2Bucket {
  head(key: string): Promise<R2Object | null>;
  get(key: string): Promise<R2Object | null>;
  put(
    key: string,
    value: ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
}

interface KvNamespace {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  getWithMetadata(
    key: string,
    options: { type: "stream" },
  ): Promise<{ value: ReadableStream | null; metadata: Record<string, unknown> | null }>;
  put(
    key: string,
    value: ArrayBuffer,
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

// Returns the stored size, or null when the track has not been ingested yet.
export async function hasStoredAudio(videoId: string): Promise<number | null> {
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
