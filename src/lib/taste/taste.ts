// The artists and styles the listener picks right after signing up. They weight
// "Descubrimiento de hoy" the same way played and saved music does.
import { getSupabase } from "@/lib/auth/client";

export interface TasteArtist {
  id: string;
  name: string;
  coverUrl?: string;
}

export interface Taste {
  artists: TasteArtist[];
  genres: string[];
  done: boolean;
}

export const EMPTY_TASTE: Taste = { artists: [], genres: [], done: false };

interface TasteRow {
  artists: unknown;
  genres: unknown;
  done: boolean | null;
}

function toArtist(value: unknown): TasteArtist | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = typeof row["name"] === "string" ? row["name"].trim() : "";
  if (!name) return null;
  return {
    id: typeof row["id"] === "string" && row["id"] ? row["id"] : name,
    name,
    ...(typeof row["coverUrl"] === "string" && row["coverUrl"]
      ? { coverUrl: row["coverUrl"] }
      : {}),
  };
}

export async function readTaste(): Promise<Taste> {
  const { data, error } = await getSupabase()
    .from("user_taste")
    .select("artists,genres,done")
    .maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_TASTE;
  const row = data as TasteRow;
  const artists = Array.isArray(row.artists)
    ? row.artists.flatMap((value) => {
        const artist = toArtist(value);
        return artist ? [artist] : [];
      })
    : [];
  const genres = Array.isArray(row.genres)
    ? row.genres.flatMap((value) => (typeof value === "string" ? [value] : []))
    : [];
  return { artists, genres, done: Boolean(row.done) };
}

export async function writeTaste(taste: Taste): Promise<void> {
  const { data } = await getSupabase().auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error("Inicia sesión para guardar tus gustos.");
  const { error } = await getSupabase().from("user_taste").upsert(
    {
      user_id: userId,
      artists: taste.artists,
      genres: taste.genres,
      done: taste.done,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}
