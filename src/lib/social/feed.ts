import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";
import { FRAMES, type BadgeProgress } from "./badges";
import type { SharedPlaylist } from "./api";

export interface ProfileLink {
  label: string;
  url: string;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  status: string;
  accent: string;
  banner_url: string | null;
  role: "user" | "admin";
  created_at: string;
  badges: string[];
  showcase_badges: string[];
  featured_badge: string | null;
  pronouns: string;
  link_url: string | null;
  profile_links: ProfileLink[];
  avatar_frame: string;
  discord_username: string;
  verified_at: string | null;
  invite_code: string | null;
  invited_by: string | null;
  terms_version: string | null;
  terms_accepted_at: string | null;
  privacy_version: string | null;
  privacy_accepted_at: string | null;
  birth_date: string | null;
  country_code: string | null;
  age_verified_at: string | null;
}

export type FeedFilter = "all" | "following" | "mine";

export interface FeedPost {
  id: string;
  user_id: string;
  body: string;
  playlist_id: string | null;
  playlist_title: string | null;
  track: Track | null;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  accent: string;
  like_count: number;
  liked_by_me: boolean;
  badges: string[];
  featured_badge: string | null;
  showcase_badges: string[];
  pronouns: string;
  link_url: string | null;
  avatar_frame: string;
}

export interface ProfilePatch {
  display_name?: string;
  username?: string;
  bio?: string;
  status?: string;
  accent?: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  featured_badge?: string | null;
  showcase_badges?: string[];
  pronouns?: string;
  link_url?: string | null;
  profile_links?: ProfileLink[];
  avatar_frame?: string;
}

export const PROFILE_COLUMNS =
  "id, username, display_name, avatar_url, bio, status, accent, banner_url, role, created_at, badges, showcase_badges, featured_badge, pronouns, link_url, profile_links, avatar_frame, discord_username, verified_at, invite_code, invited_by, terms_version, terms_accepted_at, privacy_version, privacy_accepted_at, birth_date, country_code, age_verified_at";

const FEED_COLUMNS =
  "id, user_id, body, playlist_id, playlist_title, track, created_at, username, display_name, avatar_url, accent, like_count, liked_by_me, badges, showcase_badges, featured_badge, pronouns, link_url, avatar_frame";

const MAX_LINKS = 4;

function db() {
  return getSupabase();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("Inicia sesión para continuar.");
  return id;
}

export function sanitizeLinks(links: readonly ProfileLink[] | null | undefined): ProfileLink[] {
  const clean: ProfileLink[] = [];
  for (const link of links ?? []) {
    const url = String(link?.url ?? "").trim();
    const label = String(link?.label ?? "")
      .trim()
      .slice(0, 24);
    if (!/^https?:\/\/[^\s]+$/i.test(url)) continue;
    if (clean.some((item) => item.url === url)) continue;
    clean.push({ label, url: url.slice(0, 200) });
    if (clean.length >= MAX_LINKS) break;
  }
  return clean;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await db()
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("username", username.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function updateProfile(patch: ProfilePatch): Promise<void> {
  const id = await currentUserId();
  const clean: Record<string, unknown> = {};
  if (patch.display_name !== undefined)
    clean["display_name"] = patch.display_name.trim().slice(0, 60);
  if (patch.username !== undefined) {
    const username = patch.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      throw new Error("El usuario debe tener entre 3 y 24 caracteres: letras, números o _.");
    }
    clean["username"] = username;
  }
  if (patch.bio !== undefined) clean["bio"] = patch.bio.trim().slice(0, 280);
  if (patch.status !== undefined) clean["status"] = patch.status.trim().slice(0, 80);
  if (patch.accent !== undefined) clean["accent"] = patch.accent;
  if (patch.avatar_url !== undefined) clean["avatar_url"] = patch.avatar_url?.trim() || null;
  if (patch.banner_url !== undefined) clean["banner_url"] = patch.banner_url?.trim() || null;
  if (patch.pronouns !== undefined) clean["pronouns"] = patch.pronouns.trim().slice(0, 24);
  if (patch.featured_badge !== undefined) clean["featured_badge"] = patch.featured_badge || null;
  if (patch.showcase_badges !== undefined) {
    clean["showcase_badges"] = [...new Set(patch.showcase_badges)].slice(0, 5);
  }
  if (patch.avatar_frame !== undefined) {
    clean["avatar_frame"] = FRAMES.some((frame) => frame.id === patch.avatar_frame)
      ? patch.avatar_frame
      : "none";
  }
  if (patch.link_url !== undefined) {
    const url = patch.link_url?.trim() ?? "";
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) {
      throw new Error("El enlace debe empezar por http:// o https://.");
    }
    clean["link_url"] = url || null;
  }
  if (patch.profile_links !== undefined) {
    const links = sanitizeLinks(patch.profile_links);
    clean["profile_links"] = links;
    // Keep the old single link in sync so shared links keep working.
    if (clean["link_url"] === undefined) clean["link_url"] = links[0]?.url ?? null;
  }
  const { error } = await db().from("profiles").update(clean).eq("id", id);
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) {
      throw new Error("Ese nombre de usuario ya está ocupado.");
    }
    throw error;
  }

  // Mirror the identity into the auth metadata. Everything that reads the
  // session (the player, headers, share sheets) then shows the uploaded picture
  // and the new name instead of an initial from the signup email.
  const metadata: Record<string, string> = {};
  if (clean["avatar_url"] !== undefined) {
    metadata["avatar_url"] = typeof clean["avatar_url"] === "string" ? clean["avatar_url"] : "";
  }
  if (clean["display_name"] !== undefined) metadata["display_name"] = String(clean["display_name"]);
  if (clean["username"] !== undefined) metadata["username"] = String(clean["username"]);
  if (Object.keys(metadata).length) {
    try {
      await db().auth.updateUser({ data: metadata });
    } catch {
      // The profile row is already saved: a metadata hiccup must not fail it.
    }
  }
}

export async function syncMyBadges(): Promise<BadgeProgress> {
  const { data, error } = await db().rpc("sync_my_badges");
  if (error) throw error;
  return data as BadgeProgress;
}

// ---- follows ----------------------------------------------------------------

export async function listFollowingIds(): Promise<string[]> {
  const userId = await currentUserId();
  const { data, error } = await db()
    .from("follows")
    .select("following_id")
    .eq("follower_id", userId);
  if (error) throw error;
  return (data ?? []).map((row) => (row as { following_id: string }).following_id);
}

export async function isFollowing(targetId: string): Promise<boolean> {
  const userId = await currentUserId();
  const { data, error } = await db()
    .from("follows")
    .select("following_id")
    .eq("follower_id", userId)
    .eq("following_id", targetId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function setFollow(targetId: string, following: boolean): Promise<void> {
  const userId = await currentUserId();
  if (targetId === userId) throw new Error("No puedes seguirte a ti mismo.");
  if (!following) {
    const { error } = await db()
      .from("follows")
      .delete()
      .eq("follower_id", userId)
      .eq("following_id", targetId);
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("follows")
    .insert({ follower_id: userId, following_id: targetId });
  if (error && !/duplicate key/i.test(error.message)) throw error;
}

export async function followerCounts(
  userId: string,
): Promise<{ followers: number; following: number }> {
  const [followers, following] = await Promise.all([
    db().from("follows").select("*", { count: "exact", head: true }).eq("following_id", userId),
    db().from("follows").select("*", { count: "exact", head: true }).eq("follower_id", userId),
  ]);
  return { followers: followers.count ?? 0, following: following.count ?? 0 };
}

// ---- feed -------------------------------------------------------------------

export async function listFeed(
  options: {
    filter?: FeedFilter;
    before?: string | undefined;
    limit?: number;
  } = {},
): Promise<FeedPost[]> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const filter = options.filter ?? "all";
  const userId = await currentUserId();

  let query = db().from("feed_overview").select(FEED_COLUMNS).order("created_at", {
    ascending: false,
  });

  if (filter === "mine") {
    query = query.eq("user_id", userId);
  } else if (filter === "following") {
    const ids = await listFollowingIds();
    if (!ids.length) return [];
    query = query.in("user_id", ids);
  }
  if (options.before) query = query.lt("created_at", options.before);

  const { data, error } = await query.limit(limit + 1);
  if (error) throw error;
  const rows = (data ?? []) as unknown as FeedPost[];
  return rows.slice(0, limit);
}

export async function publishPost(input: {
  body: string;
  playlistId?: string | null;
  track?: Track | null;
}): Promise<void> {
  const userId = await currentUserId();
  const body = input.body.trim();
  if (!body && !input.playlistId && !input.track) {
    throw new Error("Escribe algo o adjunta una canción o una lista.");
  }
  const { error } = await db()
    .from("feed_posts")
    .insert({
      user_id: userId,
      body: body.slice(0, 500),
      playlist_id: input.playlistId ?? null,
      track: input.track ?? null,
    });
  if (error) throw error;
}

export async function deletePost(id: string): Promise<void> {
  const { error } = await db().from("feed_posts").delete().eq("id", id);
  if (error) throw error;
}

export async function setPostLike(postId: string, liked: boolean): Promise<void> {
  const userId = await currentUserId();
  if (liked) {
    const { error } = await db()
      .from("feed_likes")
      .upsert({ post_id: postId, user_id: userId }, { onConflict: "post_id,user_id" });
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("feed_likes")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", userId);
  if (error) throw error;
}

// Uploads an avatar or banner into the public `profile` bucket, inside the
// user's own folder, and returns its public URL.
export async function uploadProfileImage(file: File, kind: "avatar" | "banner"): Promise<string> {
  const id = await currentUserId();
  if (file.size > 5 * 1024 * 1024) throw new Error("La imagen no puede pasar de 5 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${id}/${kind}-${Date.now()}.${extension}`;
  const storage = db().storage.from("profile");
  const { error } = await storage.upload(path, file, {
    upsert: true,
    contentType: file.type || "image/jpeg",
  });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}

export async function listUserPublicPlaylists(userId: string): Promise<SharedPlaylist[]> {
  const { data, error } = await db()
    .from("playlist_overview")
    .select("*")
    .eq("owner_id", userId)
    .eq("is_public", true)
    .order("updated_at", { ascending: false })
    .limit(24);
  if (error) throw error;
  return (data ?? []) as SharedPlaylist[];
}
