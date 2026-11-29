import type { User } from "@supabase/supabase-js";

const USERNAME = /^[a-z0-9_]{3,24}$/;

export function isValidUsername(value: string): boolean {
  return USERNAME.test(value.trim().toLowerCase());
}

/** The username the database trigger generates from the signup data. */
export function suggestedUsername(user: User | null): string {
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const first = [meta["display_name"], meta["full_name"], meta["name"]]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .find((value) => value.length > 0);
  const base = first || (user?.email ?? "").split("@")[0] || "oyente";
  const clean = base
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "")
    .slice(0, 24);
  return clean.length >= 3 ? clean : "oyente";
}

/**
 * True when the account still carries the automatic username created from the
 * signup data, which means the person has never chosen one.
 */
export function isAutomaticUsername(username: string, user: User | null): boolean {
  if (!username) return true;
  const base = suggestedUsername(user);
  if (username === base) return true;
  return new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\d*$`).test(username);
}

function doneKey(userId: string): string {
  return `marea:username-set:${userId}`;
}

export function usernameGateDone(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(doneKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function markUsernameGateDone(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(doneKey(userId), "1");
  } catch {
    // Private mode: the gate still ends because the profile now has a username.
  }
}
