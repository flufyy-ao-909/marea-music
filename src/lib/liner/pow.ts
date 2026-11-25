import { argon2id } from "hash-wasm";

export interface PowChallenge {
  mode: "off" | "optional" | "required";
  algorithm: string;
  token: string;
  salt: string;
  difficulty: number;
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  hashLength: number;
  expiresAt: string;
  turnstile?: { mode: "off" | "optional" | "required"; siteKey?: string; edge?: boolean };
}

export interface PowSolution {
  token: string;
  nonce: string;
}

export const SUPPORTED_POW_ALGORITHM = "argon2id-v1";

export function leadingZeroBits(bytes: Uint8Array): number {
  let bits = 0;
  for (const byte of bytes) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

function fromBase64Url(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function solvePow(ch: PowChallenge): Promise<PowSolution> {
  const salt = fromBase64Url(ch.salt);
  const left = Date.parse(ch.expiresAt) - Date.now();
  const deadline = Date.now() + Math.max(1000, (left > 0 && left < 600_000 ? left : 55_000) - 3000);
  const maxTries = 2 ** Math.min(ch.difficulty + 6, 30);
  for (let nonce = 0; nonce < maxTries && Date.now() < deadline; nonce++) {
    const hash = await argon2id({
      password: `${ch.token}:${nonce}`,
      salt,
      parallelism: ch.parallelism,
      iterations: ch.iterations,
      memorySize: ch.memoryKiB,
      hashLength: ch.hashLength,
      outputType: "binary",
    });
    if (leadingZeroBits(hash) >= ch.difficulty) return { token: ch.token, nonce: String(nonce) };
  }
  throw new Error("La verificación tardó demasiado. Inténtalo de nuevo.");
}
