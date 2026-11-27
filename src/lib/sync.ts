import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/auth/client";
import { useAuth } from "@/lib/auth/use-auth";

/**
 * Keeps every open device in step: Supabase Realtime invalidates the library
 * and social caches whenever a row this account can see changes. Without it a
 * playlist edited on the phone only appeared on the laptop after a reload.
 */
export function useCloudSync() {
  const userId = useAuth().user?.id ?? null;
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    const library = () => void qc.invalidateQueries({ queryKey: ["library"] });
    const social = () => void qc.invalidateQueries({ queryKey: ["social"] });

    const channel = supabase
      .channel(`marea-sync-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "playlists" }, library)
      .on("postgres_changes", { event: "*", schema: "public", table: "playlist_tracks" }, library)
      .on("postgres_changes", { event: "*", schema: "public", table: "playlist_members" }, library)
      .on("postgres_changes", { event: "*", schema: "public", table: "library_likes" }, library)
      .on("postgres_changes", { event: "*", schema: "public", table: "library_saved" }, library)
      .on("postgres_changes", { event: "*", schema: "public", table: "stories" }, social)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, social)
      .on("postgres_changes", { event: "*", schema: "public", table: "feed_posts" }, social)
      .on("postgres_changes", { event: "*", schema: "public", table: "feed_likes" }, social)
      .subscribe();

    // Realtime can be asleep on a locked phone, so returning to the app always
    // pulls a fresh copy as well.
    const refresh = () => {
      library();
      social();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [qc, userId]);
}
