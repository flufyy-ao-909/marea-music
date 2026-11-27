import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/auth/client";
import { useAuth } from "@/lib/auth/use-auth";

// Anything that changes what the library or the community screens show.
const TABLES = [
  "playlists",
  "playlist_tracks",
  "playlist_members",
  "library_likes",
  "library_saved",
  "stories",
  "messages",
  "feed_posts",
  "feed_likes",
] as const;

// A single action can touch several rows (add a track also bumps the playlist),
// and importing a library writes dozens, so refetching per row would be waste.
const DEBOUNCE_MS = 300;

export function useCloudSync() {
  const userId = useAuth().user?.id ?? null;
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    let pending: ReturnType<typeof setTimeout> | null = null;

    const refresh = () => {
      if (pending) clearTimeout(pending);
      pending = setTimeout(() => {
        pending = null;
        void qc.invalidateQueries({ queryKey: ["library"] });
        void qc.invalidateQueries({ queryKey: ["social"] });
      }, DEBOUNCE_MS);
    };

    let channel = supabase.channel("marea-sync");
    for (const table of TABLES) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe((status) => {
      if (import.meta.env.DEV) console.info("[marea] realtime:", status);
    });

    // A phone that slept loses the socket, so coming back always refetches.
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      if (pending) clearTimeout(pending);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [qc, userId]);
}
