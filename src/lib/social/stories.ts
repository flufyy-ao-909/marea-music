import { getSupabase } from "@/lib/auth/client";
import type { Track } from "@/lib/music/model";

export interface Story {
  id: string;
  user_id: string;
  caption: string;
  image_url: string | null;
  track: Track | null;
  created_at: string;
  expires_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  accent: string;
  badges: string[];
  featured_badge: string | null;
}

export interface Message {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export interface Conversation {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  badges: string[];
  featuredBadge: string | null;
  lastBody: string;
  lastAt: string;
  unread: number;
  lastFromMe: boolean;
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

// ---- stories ----------------------------------------------------------------

export async function listStories(): Promise<Story[]> {
  const { data, error } = await db()
    .from("story_overview")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as Story[];
}

export async function publishStory(input: {
  caption: string;
  imageUrl?: string | null;
  track?: Track | null;
}): Promise<void> {
  const userId = await currentUserId();
  const caption = input.caption.trim();
  if (!caption && !input.imageUrl && !input.track) {
    throw new Error("Escribe algo o añade un enlace de imagen.");
  }
  const { error } = await db()
    .from("stories")
    .insert({
      user_id: userId,
      caption: caption.slice(0, 200),
      image_url: input.imageUrl?.trim() || null,
      track: input.track ?? null,
    });
  if (error) throw error;
}

export async function deleteStory(id: string): Promise<void> {
  const { error } = await db().from("stories").delete().eq("id", id);
  if (error) throw error;
}

// ---- messages ---------------------------------------------------------------

export async function listConversations(): Promise<Conversation[]> {
  const me = await currentUserId();
  const { data, error } = await db()
    .from("messages")
    .select("id, sender_id, recipient_id, body, created_at, read_at")
    .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const rows = (data ?? []) as Message[];

  const otherIds = [
    ...new Set(rows.map((m) => (m.sender_id === me ? m.recipient_id : m.sender_id))),
  ];
  const profiles = new Map<
    string,
    {
      username: string;
      display_name: string;
      avatar_url: string;
      badges: string[];
      featured_badge: string | null;
    }
  >();
  if (otherIds.length) {
    const { data: people, error: peopleError } = await db()
      .from("profiles")
      .select("id, username, display_name, avatar_url, badges, featured_badge")
      .in("id", otherIds);
    if (peopleError) throw peopleError;
    for (const person of people ?? []) {
      const row = person as {
        id: string;
        username: string;
        display_name: string;
        avatar_url: string | null;
        badges: string[] | null;
        featured_badge: string | null;
      };
      profiles.set(row.id, {
        username: row.username,
        display_name: row.display_name,
        avatar_url: row.avatar_url ?? "",
        badges: row.badges ?? [],
        featured_badge: row.featured_badge,
      });
    }
  }

  const conversations = new Map<string, Conversation>();
  for (const message of rows) {
    const other = message.sender_id === me ? message.recipient_id : message.sender_id;
    const existing = conversations.get(other);
    const unreadDelta = message.recipient_id === me && !message.read_at ? 1 : 0;
    if (!existing) {
      const person = profiles.get(other);
      conversations.set(other, {
        userId: other,
        username: person?.username ?? "usuario",
        displayName: person?.display_name ?? person?.username ?? "Usuario",
        avatarUrl: person?.avatar_url || null,
        badges: person?.badges ?? [],
        featuredBadge: person?.featured_badge ?? null,
        lastBody: message.body,
        lastAt: message.created_at,
        unread: unreadDelta,
        lastFromMe: message.sender_id === me,
      });
    } else if (unreadDelta) {
      existing.unread += unreadDelta;
    }
  }

  return [...conversations.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export async function listThread(otherId: string): Promise<Message[]> {
  const me = await currentUserId();
  const { data, error } = await db()
    .from("messages")
    .select("id, sender_id, recipient_id, body, created_at, read_at")
    .or(
      `and(sender_id.eq.${me},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me})`,
    )
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Message[];
}

export async function sendMessage(otherId: string, body: string): Promise<void> {
  const me = await currentUserId();
  const text = body.trim();
  if (!text) throw new Error("Escribe un mensaje.");
  const { error } = await db()
    .from("messages")
    .insert({ sender_id: me, recipient_id: otherId, body: text.slice(0, 1000) });
  if (error) throw error;
}

export async function markThreadRead(otherId: string): Promise<void> {
  const me = await currentUserId();
  const { error } = await db()
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", me)
    .eq("sender_id", otherId)
    .is("read_at", null);
  if (error) throw error;
}

export async function findPerson(username: string) {
  const { data, error } = await db()
    .from("profiles")
    .select("id, username, display_name, avatar_url, badges, featured_badge")
    .eq("username", username.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data as {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    badges: string[];
    featured_badge: string | null;
  } | null;
}
