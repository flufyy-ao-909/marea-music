import { signRequest, syncServerTime } from "./signer";
import { solvePow, SUPPORTED_POW_ALGORITHM, type PowChallenge, type PowSolution } from "./pow";
import { readSession, writeSession, type LinerSession, type LinerUser } from "./session";
import { linerTransport } from "./transport.functions";

export const LINER_API = "https://api.tryliner.fun";

export type HumanCheckMode = "optional" | "required";
export type HumanCheckAction = "login" | "register";
export type HumanCheckPrompt = (mode: HumanCheckMode, action: HumanCheckAction) => Promise<string | null>;

export class LinerApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "LinerApiError";
  }
}

export const BLOCKED_MESSAGE =
  "Liner ha rechazado la conexión compatible con escritorio. Inténtalo de nuevo más tarde.";

function platform(): "windows" | "macos" | "linux" | "desktop" {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("win")) return "windows";
  if (ua.includes("mac")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "desktop";
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  method?: Method;
  body?: string | null;
  auth?: boolean;
}

async function send(path: string, method: Method, body: string | null, token: string | null) {
  const signed = await signRequest(method, path, body);
  const signature = signed["x-liner-signature"];
  const timestamp = signed["x-liner-timestamp"];
  const nonce = signed["x-liner-nonce"];
  if (!signature || !timestamp || !nonce) throw new Error("No se pudo firmar la conexión.");
  try {
    return await linerTransport({
      data: {
        method, path, body, signature, timestamp, nonce, platform: platform(),
        ...(token ? { token } : {}),
      },
    });
  } catch {
    throw new LinerApiError(0, "No se pudo conectar con Liner. Inténtalo de nuevo.", "NETWORK_ERROR");
  }
}

let refreshing: Promise<LinerSession | null> | null = null;

// Same refresh call as the desktop client (POST /v1/auth/refresh { refreshToken }).
export function refreshSession(): Promise<LinerSession | null> {
  if (refreshing) return refreshing;
  const current = readSession();
  if (!current?.refreshToken) return Promise.resolve(null);
  refreshing = (async () => {
    try {
      const res = await send("/v1/auth/refresh", "POST", JSON.stringify({ refreshToken: current.refreshToken }), null);
      syncServerTime(res.date);
      if (res.status >= 200 && res.status < 300 && res.body) {
        const next = JSON.parse(res.body) as Partial<LinerSession>;
        const merged: LinerSession = { ...current, ...next, user: next.user ?? current.user } as LinerSession;
        writeSession(merged);
        return merged;
      }
      if (res.status === 401 || res.status === 403) {
        const latest = readSession();
        if (latest && latest.refreshToken !== current.refreshToken) return latest;
        if (!res.blocked) writeSession(null);
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

function expiresSoon(session: LinerSession): boolean {
  const at = Date.parse(session.accessTokenExpiresAt);
  return Number.isFinite(at) && at - Date.now() < 60_000;
}

export async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const method = init.method ?? "GET";
  const body = init.body ?? null;
  let session = init.auth === false ? null : readSession();
  if (session && expiresSoon(session)) session = (await refreshSession()) ?? session;
  let res = await send(path, method, body, session?.accessToken ?? null);
  syncServerTime(res.date);
  if (res.status === 401 && session && init.auth !== false) {
    const next = await refreshSession();
    if (next) {
      res = await send(path, method, body, next.accessToken);
      syncServerTime(res.date);
    }
  }
  if (res.status === 0) throw new LinerApiError(0, "Liner no responde. Inténtalo de nuevo.", "NETWORK_ERROR");
  if (res.blocked) throw new LinerApiError(403, BLOCKED_MESSAGE, "BLOCKED");
  const data = res.body ? (JSON.parse(res.body) as Record<string, unknown>) : {};
  if (res.status < 200 || res.status >= 300) {
    const message =
      typeof data["message"] === "string"
        ? data["message"]
        : typeof data["error"] === "string"
          ? data["error"]
          : res.status === 401
            ? "Correo o contraseña incorrectos."
            : `Error del servidor (${res.status}).`;
    throw new LinerApiError(res.status, message, typeof data["code"] === "string" ? data["code"] : undefined);
  }
  return (res.body ? data : undefined) as T;
}

interface AuthProof {
  pow?: PowSolution | undefined;
  turnstile?: string | undefined;
  edge?: boolean;
}

async function proofFor(
  email: string,
  humanCheck: HumanCheckPrompt,
  action: HumanCheckAction,
): Promise<AuthProof> {
  let ch: PowChallenge;
  try {
    ch = await request<PowChallenge>("/v1/auth/challenge", {
      method: "POST",
      body: JSON.stringify({ purpose: action, email }),
      auth: false,
    });
  } catch (e) {
    if (e instanceof LinerApiError && e.status === 404) return {};
    throw e;
  }
  const work =
    ch.mode === "off" || ch.algorithm !== SUPPORTED_POW_ALGORITHM ? undefined : solvePow(ch);
  void work?.catch(() => undefined);
  const tsMode = ch.turnstile?.mode ?? "off";
  let turnstile: string | undefined;
  if (tsMode !== "off" || ch.turnstile?.edge) {
    const mode: HumanCheckMode = tsMode === "required" ? "required" : "optional";
    turnstile = (await humanCheck(mode, action)) ?? undefined;
    if (!turnstile && mode === "required") {
      throw new LinerApiError(0, "Hace falta completar la verificación humana.", "HUMAN_CHECK");
    }
  }
  return { pow: await work, turnstile, edge: ch.turnstile?.edge === true };
}

export async function login(
  email: string,
  password: string,
  humanCheck: HumanCheckPrompt,
): Promise<LinerSession> {
  const proof = await proofFor(email, humanCheck, "login");
  const result = await request<LinerSession>("/v1/auth/login", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email, password, pow: proof.pow, turnstile: proof.turnstile }),
  });
  writeSession(result);
  return result;
}

export interface RegisterInput {
  email: string;
  password: string;
  username: string;
  displayName: string;
}

// Same registration flow as the official client: signed request, human check for
// "register", then the returned Liner session is stored like a login.
export async function register(
  input: RegisterInput,
  humanCheck: HumanCheckPrompt,
): Promise<LinerSession> {
  const email = input.email.trim().toLowerCase();
  const proof = await proofFor(email, humanCheck, "register");
  const result = await request<LinerSession>("/v1/auth/register", {
    method: "POST",
    auth: false,
    body: JSON.stringify({
      email,
      password: input.password,
      username: input.username.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      pow: proof.pow,
      turnstile: proof.turnstile,
    }),
  });
  writeSession(result);
  return result;
}

export interface UsernameAvailability {
  username?: string;
  available: boolean;
  valid?: boolean;
}

export function usernameAvailable(username: string): Promise<UsernameAvailability> {
  return request<UsernameAvailability>(
    `/v1/auth/username-available?username=${encodeURIComponent(username.trim().toLowerCase())}`,
    { auth: false },
  );
}

export function getMe(): Promise<LinerUser> {
  return request<LinerUser>("/v1/me");
}

export async function logout(): Promise<void> {
  const session = readSession();
  if (session) {
    try {
      await request("/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
    } catch {
      // Sign out locally even if the server is unreachable.
    }
  }
  writeSession(null);
}

export function humanCheckUrl(action: HumanCheckAction = "login"): string {
  return `${LINER_API}/v1/auth/verify?action=${action}`;
}
