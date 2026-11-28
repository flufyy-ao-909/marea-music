import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";
import type { BadgeProgress } from "./badges";
import type { SharedPlaylist } from "./api";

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
  featured_badge: string | null;
  pronouns: string;
  link_url: string | null;
}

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
  pronouns: string;
  link_url: string | null;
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
  pronouns?: string;
  link_url?: string | null;
}

function db() {
  return getSupabase();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("Inicia sesión para continuar.");
  return id;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await db()
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, bio, status, accent, banner_url, role, created_at, badges, featured_badge, pronouns, link_url",
    )
    .eq("username", username.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function updateProfile(patch: ProfilePatch): Promise<void> {
  const id = await currentUserId();
  const clean: ProfilePatch = {};
  if (patch.display_name !== undefined) clean.display_name = patch.display_name.trim().slice(0, 60);
  if (patch.username !== undefined) {
    const username = patch.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      throw new Error("El usuario debe tener entre 3 y 24 caracteres: letras, números o _.");
    }
    clean.username = username;
  }
  if (patch.bio !== undefined) clean.bio = patch.bio.trim().slice(0, 280);
  if (patch.status !== undefined) clean.status = patch.status.trim().slice(0, 80);
  if (patch.accent !== undefined) clean.accent = patch.accent;
  if (patch.avatar_url !== undefined) clean.avatar_url = patch.avatar_url?.trim() || null;
  if (patch.banner_url !== undefined) clean.banner_url = patch.banner_url?.trim() || null;
  if (patch.pronouns !== undefined) clean.pronouns = patch.pronouns.trim().slice(0, 24);
  if (patch.featured_badge !== undefined) clean.featured_badge = patch.featured_badge || null;
  if (patch.link_url !== undefined) {
    const url = patch.link_url?.trim() ?? "";
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) {
      throw new Error("El enlace debe empezar por http:// o https://.");
    }
    clean.link_url = url || null;
  }
  const { error } = await db().from("profiles").update(clean).eq("id", id);
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) {
      throw new Error("Ese nombre de usuario ya está ocupado.");
    }
    throw error;
  }
}

export async function syncMyBadges(): Promise<BadgeProgress> {
  const { data, error } = await db().rpc("sync_my_badges");
  if (error) throw error;
  return data as BadgeProgress;
}

export async function listFeed(limit = 40): Promise<FeedPost[]> {
  const { data, error } = await db()
    .from("feed_overview")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as FeedPost[];
}

export async function publishPost(input: {
  body: string;
  playlistId?: string | null;
  track?: Track | null;
}): Promise<void> {
  const userId = await currentUserId();
  const body = input.body.trim();
  if (!body && !input.playlistId && !input.track) {
    throw new Error("Escribe algo o adjunta una lista.");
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
