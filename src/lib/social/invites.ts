import { getSupabase } from "@/lib/auth/client";

export interface InvitedPerson {
  username: string;
  display_name: string;
  avatar_url: string | null;
  verified: boolean;
  created_at: string;
}

export interface InviteStats {
  code: string;
  count: number;
  verified: number;
  invited: InvitedPerson[];
}

export interface ClaimInviteResult {
  ok: boolean;
  reason?: "unknown_code" | "own_code" | "already" | undefined;
  count?: number | undefined;
}

export interface TopInviter {
  username: string;
  display_name: string;
  avatar_url: string | null;
  invite_count: number;
}

function db() {
  return getSupabase();
}

function normalizeStats(value: unknown): InviteStats | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const code = typeof raw["code"] === "string" ? raw["code"] : "";
  if (!code) return null;
  const invited = Array.isArray(raw["invited"])
    ? (raw["invited"] as Record<string, unknown>[]).flatMap((entry) => {
        const username = typeof entry["username"] === "string" ? entry["username"] : "";
        if (!username) return [];
        return [
          {
            username,
            display_name:
              typeof entry["display_name"] === "string" ? entry["display_name"] : username,
            avatar_url: typeof entry["avatar_url"] === "string" ? entry["avatar_url"] : null,
            verified: entry["verified"] === true,
            created_at:
              typeof entry["created_at"] === "string"
                ? entry["created_at"]
                : new Date().toISOString(),
          },
        ];
      })
    : [];
  return {
    code,
    count: typeof raw["count"] === "number" ? raw["count"] : invited.length,
    verified: typeof raw["verified"] === "number" ? raw["verified"] : 0,
    invited,
  };
}

export async function getInviteStats(): Promise<InviteStats | null> {
  const { data, error } = await db().rpc("invite_stats");
  if (error) throw error;
  return normalizeStats(data);
}

export async function claimInvite(code: string): Promise<ClaimInviteResult> {
  const clean = code.trim();
  if (!clean) return { ok: false, reason: "unknown_code" };
  const { data, error } = await db().rpc("claim_invite", { p_code: clean });
  if (error) throw error;
  const raw = (data ?? {}) as Record<string, unknown>;
  const reason = raw["reason"];
  return {
    ok: raw["ok"] === true,
    ...(typeof reason === "string" ? { reason: reason as ClaimInviteResult["reason"] } : {}),
    ...(typeof raw["count"] === "number" ? { count: raw["count"] } : {}),
  };
}

export async function listTopInviters(limit = 10): Promise<TopInviter[]> {
  const { data, error } = await db().rpc("top_inviters", { p_limit: limit });
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).flatMap((row) => {
    const username = typeof row["username"] === "string" ? row["username"] : "";
    if (!username) return [];
    return [
      {
        username,
        display_name: typeof row["display_name"] === "string" ? row["display_name"] : username,
        avatar_url: typeof row["avatar_url"] === "string" ? row["avatar_url"] : null,
        invite_count: typeof row["invite_count"] === "number" ? row["invite_count"] : 0,
      },
    ];
  });
}

/** Stores the Discord account on the profile, which also grants the tag. */
export async function linkDiscordAccount(discordId: string, username: string): Promise<void> {
  const { error } = await db().rpc("link_my_discord", {
    p_discord_id: discordId,
    p_discord_username: username,
  });
  if (error) throw error;
}

export function inviteUrl(code: string): string {
  const base = typeof window === "undefined" ? "" : window.location.origin;
  return `${base}/?invite=${encodeURIComponent(code)}`;
}
