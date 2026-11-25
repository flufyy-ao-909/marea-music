// Browser port of Liner's request signer: runs the official signer WebAssembly in the page.
import { SIGNER_WASM_BASE64 } from "./signer-wasm";

interface SignerExports {
  memory: WebAssembly.Memory;
  liner_alloc: (len: number) => number;
  liner_dealloc: (ptr: number, len: number) => void;
  liner_get_result_ptr: () => number;
  liner_get_result_len: () => number;
  liner_sign_request: (
    mp: number, ml: number, pp: number, pl: number, bp: number, bl: number,
    ts: bigint, np: number, nl: number,
  ) => number;
}

let exportsPromise: Promise<SignerExports> | null = null;
let serverOffsetMs = 0;

function loadSigner(): Promise<SignerExports> {
  if (!exportsPromise) {
    const binary = atob(SIGNER_WASM_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    exportsPromise = WebAssembly.instantiate(bytes, {}).then(
      (r) => r.instance.exports as unknown as SignerExports,
    );
  }
  return exportsPromise;
}

export function syncServerTime(dateHeader: string | null): void {
  if (!dateHeader) return;
  const ms = Date.parse(dateHeader);
  if (!Number.isNaN(ms) && ms > 0) serverOffsetMs = ms - Date.now();
}

function adjustedTimestamp(): number {
  return Math.floor((Date.now() + serverOffsetMs) / 1000);
}

function randomNonce(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export type SignedHeaders = Record<string, string>;

export async function signRequest(
  method: string,
  path: string,
  body: string | null,
): Promise<SignedHeaders> {
  const wasm = await loadSigner();
  const enc = new TextEncoder();
  const timestamp = adjustedTimestamp();
  const nonce = randomNonce();
  const pass = (s: string) => {
    const data = enc.encode(s);
    const ptr = wasm.liner_alloc(data.length);
    new Uint8Array(wasm.memory.buffer, ptr, data.length).set(data);
    return { ptr, len: data.length, free: () => wasm.liner_dealloc(ptr, data.length) };
  };
  const m = pass(method.toUpperCase().trim());
  const p = pass((path.split("?")[0] ?? "").trim());
  const b = pass(body ?? "");
  const n = pass(nonce);
  try {
    const code = wasm.liner_sign_request(
      m.ptr, m.len, p.ptr, p.len, b.ptr, b.len, BigInt(timestamp), n.ptr, n.len,
    );
    if (code !== 0) throw new Error(`signer failed (${code})`);
    const rp = wasm.liner_get_result_ptr();
    const rl = wasm.liner_get_result_len();
    const signature = new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, rp, rl).slice());
    return {
      "x-liner-signature": signature,
      "x-liner-timestamp": String(timestamp),
      "x-liner-nonce": nonce,
    };
  } finally {
    m.free(); p.free(); b.free(); n.free();
  }
}
