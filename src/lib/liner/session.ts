export interface LinerUser {
  id: string;
  email?: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
}

export interface LinerSession {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  user: LinerUser;
}

// Same storage key the Liner client uses in its renderer.
const KEY = "liner_auth_session";
const EVENT = "liner:auth-changed";

export function readSession(): LinerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LinerSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(next: LinerSession | null): void {
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function onSessionChange(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
