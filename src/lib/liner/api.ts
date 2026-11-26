import { signRequest, syncServerTime } from "./signer";
import { catalogTransport } from "./transport.functions";

// Public catalog host used during the transition to Marea's independent catalog.
export const LINER_API = "https://api.tryliner.fun";

export class CatalogApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "CatalogApiError";
  }
}

export const BLOCKED_MESSAGE =
  "El catálogo público no está disponible ahora mismo. Inténtalo de nuevo más tarde.";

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
}

async function send(path: string, method: Method, body: string | null) {
  const signed = await signRequest(method, path, body);
  const signature = signed["x-liner-signature"];
  const timestamp = signed["x-liner-timestamp"];
  const nonce = signed["x-liner-nonce"];
  if (!signature || !timestamp || !nonce) throw new Error("No se pudo firmar la conexión.");
  try {
    return await catalogTransport({
      data: { method, path, body, signature, timestamp, nonce, platform: platform() },
    });
  } catch {
    throw new CatalogApiError(0, "El catálogo no responde. Inténtalo de nuevo.", "NETWORK_ERROR");
  }
}

export async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const method = init.method ?? "GET";
  const body = init.body ?? null;
  const res = await send(path, method, body);
  syncServerTime(res.date);
  if (res.status === 0) {
    throw new CatalogApiError(0, "El catálogo no responde. Inténtalo de nuevo.", "NETWORK_ERROR");
  }
  if (res.blocked) throw new CatalogApiError(403, BLOCKED_MESSAGE, "BLOCKED");
  const data = res.body ? (JSON.parse(res.body) as Record<string, unknown>) : {};
  if (res.status < 200 || res.status >= 300) {
    const message =
      typeof data["message"] === "string"
        ? data["message"]
        : typeof data["error"] === "string"
          ? data["error"]
          : `Error del servidor (${res.status}).`;
    throw new CatalogApiError(
      res.status,
      message,
      typeof data["code"] === "string" ? data["code"] : undefined,
    );
  }
  return (res.body ? data : undefined) as T;
}
