import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";

export type MemberRole = "viewer" | "editor";

export interface SharedPlaylist {
  id: string;
  title: string;
  description: string;
  is_public: boolean;
  owner_id: string;
  owner_username: string;
  owner_name: string;
  owner_avatar: string | null;
  is_owner: boolean;
  my_role: MemberRole | null;
  track_count: number;
  member_count: number;
  cover_url: string | null;
  created_at: string;
  updated_at: string;
  viewer_is_admin: boolean;
  kind: "personal" | "shared";
}

export interface SharedTrackRow {
  id: string;
  position: number;
  track: Track;
  added_by: string | null;
  added_at: string;
}

export interface SharedMember {
  user_id: string;
  role: MemberRole;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface Person {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: "user" | "admin";
  badges: string[];
  featured_badge: string | null;
  pronouns: string;
  link_url: string | null;
}

function db() {
  return getSupabase();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("Inicia sesión para usar listas compartidas.");
  return id;
}

export async function listSharedPlaylists(): Promise<SharedPlaylist[]> {
  const { data, error } = await db()
    .from("playlist_overview")
    .select("*")
    .eq("kind", "shared")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as SharedPlaylist[];
}

export async function getSharedPlaylist(id: string): Promise<SharedPlaylist | null> {
  const { data, error } = await db()
    .from("playlist_overview")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as SharedPlaylist | null) ?? null;
}

export async function getSharedTracks(id: string): Promise<SharedTrackRow[]> {
  const { data, error } = await db()
    .from("playlist_tracks")
    .select("id, position, track, added_by, added_at")
    .eq("playlist_id", id)
    .order("position", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SharedTrackRow[];
}

export async function getSharedMembers(id: string): Promise<SharedMember[]> {
  const { data, error } = await db()
    .from("playlist_member_overview")
    .select("user_id, role, username, display_name, avatar_url")
    .eq("playlist_id", id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SharedMember[];
}

// Supabase reports the most common creation failures as opaque PostgREST errors;
// translate them so the toast says what to fix instead of "no se pudo".
function playlistErrorMessage(message: string): string {
  if (/row-level security|permission denied|42501/i.test(message)) {
    return "Tu cuenta todavía no tiene permiso para crear listas. Vuelve a iniciar sesión e inténtalo de nuevo.";
  }
  if (/schema cache|kind/i.test(message)) {
    return "La base de datos está desactualizada: aplica la migración pendiente y vuelve a intentarlo.";
  }
  if (/char_length|check constraint|violates/i.test(message)) {
    return "Ese nombre de lista no es válido. Prueba con otro.";
  }
  return `No se pudo crear la lista: ${message}`;
}

export async function createSharedPlaylist(
  title: string,
  isPublic = false,
  kind: "personal" | "shared" = "shared",
): Promise<SharedPlaylist> {
  const owner = await currentUserId();
  const clean = title.trim();
  const { data, error } = await db()
    .from("playlists")
    .insert({ owner_id: owner, title: clean, is_public: isPublic, kind })
    .select("id")
    .maybeSingle();
  if (error) throw new Error(playlistErrorMessage(error.message));

  // The row exists now even when RETURNING is filtered out by a policy, so look
  // it up before giving up: the playlist must appear right after creating it.
  let id = (data as { id: string } | null)?.id ?? null;
  if (!id) {
    try {
      const { data: found } = await db()
        .from("playlists")
        .select("id")
        .eq("owner_id", owner)
        .eq("title", clean)
        .eq("kind", kind)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      id = (found as { id: string } | null)?.id ?? null;
    } catch {
      id = null;
    }
  }
  if (!id) {
    throw new Error("La lista se creó, pero no se pudo cargar. Actualiza la página para verla.");
  }

  const created = await getSharedPlaylist(id).catch(() => null);
  if (created) return created;

  // The view may lag behind a just-created row; show it with the data we have.
  const now = new Date().toISOString();
  return {
    id,
    title: clean,
    description: "",
    is_public: isPublic,
    owner_id: owner,
    owner_username: "",
    owner_name: "",
    owner_avatar: null,
    is_owner: true,
    my_role: null,
    track_count: 0,
    member_count: 0,
    cover_url: null,
    created_at: now,
    updated_at: now,
    viewer_is_admin: false,
    kind,
  };
}

export async function updateSharedPlaylist(
  id: string,
  patch: { title?: string; description?: string; is_public?: boolean },
): Promise<void> {
  const { error } = await db()
    .from("playlists")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteSharedPlaylist(id: string): Promise<void> {
  const { error } = await db().from("playlists").delete().eq("id", id);
  if (error) throw error;
}

export async function addSharedTrack(id: string, track: Track): Promise<void> {
  const userId = await currentUserId();
  const { data: last, error: readError } = await db()
    .from("playlist_tracks")
    .select("position")
    .eq("playlist_id", id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) throw readError;
  const position = ((last as { position?: number } | null)?.position ?? -1) + 1;
  const { error } = await db()
    .from("playlist_tracks")
    .insert({ playlist_id: id, position, track, added_by: userId });
  if (error) throw error;
  await db().from("playlists").update({ updated_at: new Date().toISOString() }).eq("id", id);
}

export async function removeSharedTrack(rowId: string): Promise<void> {
  const { error } = await db().from("playlist_tracks").delete().eq("id", rowId);
  if (error) throw error;
}

export async function sharePlaylist(
  id: string,
  identifier: string,
  role: MemberRole,
): Promise<Person> {
  const { data, error } = await db().rpc("share_playlist", {
    p_playlist: id,
    p_identifier: identifier.trim(),
    p_role: role,
  });
  if (error) throw error;
  return data as Person;
}

export async function removePlaylistMember(id: string, userId: string): Promise<void> {
  const { error } = await db().rpc("remove_playlist_member", {
    p_playlist: id,
    p_user: userId,
  });
  if (error) throw error;
}

export async function listPeople(): Promise<Person[]> {
  const { data, error } = await db()
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, role, badges, featured_badge, pronouns, link_url",
    )
    .order("username", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Person[];
}

export async function listPublicPlaylists(): Promise<SharedPlaylist[]> {
  const { data, error } = await db()
    .from("playlist_overview")
    .select("*")
    .eq("is_public", true)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as SharedPlaylist[];
}
