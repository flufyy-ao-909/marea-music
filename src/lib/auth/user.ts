import type { User } from "@supabase/supabase-js";

export interface MareaUser {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
}

function metadataString(user: User, key: string): string {
  const value = user.user_metadata?.[key];
  return typeof value === "string" ? value.trim() : "";
}

export function userFromSupabase(user: User | null): MareaUser | null {
  if (!user) return null;
  const email = user.email ?? "";
  const fallback = email.split("@")[0] ?? "oyente";
  const displayName =
    metadataString(user, "display_name") ||
    metadataString(user, "full_name") ||
    metadataString(user, "name") ||
    fallback;
  const username =
    metadataString(user, "username") ||
    metadataString(user, "user_name") ||
    metadataString(user, "preferred_username") ||
    fallback;
  const avatarUrl = metadataString(user, "avatar_url") || metadataString(user, "picture") || null;
  return { id: user.id, email, displayName, username, avatarUrl };
}

export function discordIdentity(user: User | null): { id: string; username: string } | null {
  const identity = user?.identities?.find((item) => item.provider === "discord");
  if (!identity) return null;
  const data = identity.identity_data ?? {};
  const id =
    (typeof data["sub"] === "string" && data["sub"]) ||
    (typeof identity.id === "string" ? identity.id : "");
  const username =
    (typeof data["username"] === "string" && data["username"]) ||
    (typeof data["preferred_username"] === "string" && data["preferred_username"]) ||
    "";
  return id ? { id, username } : null;
}

export function userInitials(user: MareaUser | null): string {
  if (!user) return "M";
  const parts = user.displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return (parts[0]?.[0] ?? user.email[0] ?? "M").toUpperCase();
}
