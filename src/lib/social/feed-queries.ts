import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/use-auth";
import { catalog } from "@/lib/catalog/catalog";
import { toClientTrack, type Track } from "@/lib/music/model";
import { useLikedTracks } from "@/lib/library/queries";
import { getSupabase } from "@/lib/auth/client";
import { socialKeys } from "./queries";
import {
  deletePost,
  getProfileByUsername,
  listFeed,
  listUserPublicPlaylists,
  publishPost,
  setPostLike,
  syncMyBadges,
  updateProfile,
  type Profile,
  type ProfilePatch,
} from "./feed";

export const feedKeys = {
  feed: ["social", "feed"] as const,
  profile: (username: string) => ["social", "profile", username] as const,
  me: ["social", "me"] as const,
  badgeProgress: ["social", "badge-progress"] as const,
  userPlaylists: (userId: string) => ["social", "user-playlists", userId] as const,
};

export function useFeed() {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: feedKeys.feed,
    enabled: signedIn,
    queryFn: () => listFeed(),
    staleTime: 10_000,
  });
}

export function useProfile(username: string) {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: feedKeys.profile(username),
    enabled: signedIn && Boolean(username),
    queryFn: () => getProfileByUsername(username),
  });
}

export function useMyProfile() {
  const userId = useAuth().user?.id ?? null;
  return useQuery({
    queryKey: [...feedKeys.me, userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await getSupabase()
        .from("profiles")
        .select(
          "id, username, display_name, avatar_url, bio, status, accent, banner_url, role, created_at, badges, featured_badge, pronouns, link_url",
        )
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as Profile | null) ?? null;
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfilePatch) => updateProfile(patch),
    onSuccess: () => {
      toast.success("Perfil actualizado");
      void qc.invalidateQueries({ queryKey: feedKeys.me });
      void qc.invalidateQueries({ queryKey: ["social", "profile"] });
      void qc.invalidateQueries({ queryKey: feedKeys.badgeProgress });
      void qc.invalidateQueries({ queryKey: socialKeys.people });
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el perfil.");
    },
  });
}

// Runs the server-side mission check once when the player opens their own
// profile. The RPC returns the counters, so the panel can draw every bar
// without a pile of separate queries.
export function useBadgeProgress() {
  const signedIn = Boolean(useAuth().user?.id);
  const qc = useQueryClient();
  return useQuery({
    queryKey: feedKeys.badgeProgress,
    enabled: signedIn,
    staleTime: 60_000,
    queryFn: async () => {
      const progress = await syncMyBadges();
      void qc.invalidateQueries({ queryKey: feedKeys.me });
      void qc.invalidateQueries({ queryKey: ["social", "profile"] });
      void qc.invalidateQueries({ queryKey: socialKeys.people });
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
      return progress;
    },
  });
}

export function usePublishPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; playlistId?: string | null; track?: Track | null }) =>
      publishPost(input),
    onSuccess: () => {
      toast.success("Publicado en el feed");
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo publicar.");
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePost(id),
    onSuccess: () => {
      toast.success("Publicación eliminada");
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: () => toast.error("No se pudo eliminar la publicación."),
  });
}

export function useTogglePostLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, liked }: { postId: string; liked: boolean }) =>
      setPostLike(postId, liked),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: () => toast.error("No se pudo actualizar el me gusta."),
  });
}

export function useTrendingTracks() {
  return useQuery({
    queryKey: ["social", "trending"],
    staleTime: 30 * 60_000,
    queryFn: async (): Promise<Track[]> => {
      const result = await catalog.search("los más escuchados esta semana", "track");
      const tracks = result.items
        .filter((item) => item.type === "track")
        .map((item) => toClientTrack(item));
      return tracks.slice(0, 12);
    },
  });
}

// Tracks from the artists the person already likes, minus the ones they know.
export function useSimilarTracks() {
  const liked = useLikedTracks();
  const likedIds = (liked.data ?? []).map((track) => track.id);
  return useQuery({
    queryKey: ["social", "similar", likedIds.length],
    enabled: likedIds.length > 0,
    staleTime: 15 * 60_000,
    queryFn: async (): Promise<Track[]> => {
      const artists = new Set<string>();
      for (const track of liked.data ?? []) {
        const names = track.artistList?.map((artist) => artist.name) ?? track.artists.split(",");
        for (const name of names) {
          const clean = name.trim();
          if (clean && clean.toLowerCase() !== "unknown") artists.add(clean);
          if (artists.size >= 3) break;
        }
        if (artists.size >= 3) break;
      }

      const seen = new Set(likedIds);
      const tracks: Track[] = [];
      for (const artist of artists) {
        try {
          const result = await catalog.search(artist, "track");
          for (const item of result.items) {
            if (item.type !== "track") continue;
            const track = toClientTrack(item);
            if (seen.has(track.id)) continue;
            seen.add(track.id);
            tracks.push(track);
            if (tracks.length >= 12) break;
          }
        } catch {
          // One failing search should not empty the shelf.
        }
        if (tracks.length >= 12) break;
      }
      return tracks;
    },
  });
}

export function useUserPublicPlaylists(userId: string | undefined) {
  return useQuery({
    queryKey: feedKeys.userPlaylists(userId ?? ""),
    enabled: Boolean(userId),
    queryFn: () => listUserPublicPlaylists(userId as string),
    staleTime: 30_000,
  });
}
