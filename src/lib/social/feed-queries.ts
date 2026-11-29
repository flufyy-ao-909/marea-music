import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/use-auth";
import { userFromSupabase } from "@/lib/auth/user";
import { catalog } from "@/lib/catalog/catalog";
import { toClientTrack, type Track } from "@/lib/music/model";
import { useLikedTracks } from "@/lib/library/queries";
import { getSupabase } from "@/lib/auth/client";
import { socialKeys } from "./queries";
import {
  deletePost,
  followerCounts,
  getProfileByUsername,
  isFollowing,
  listFeed,
  listUserPublicPlaylists,
  PROFILE_COLUMNS,
  publishPost,
  setFollow,
  setPostLike,
  syncMyBadges,
  updateProfile,
  type FeedFilter,
  type FeedPost,
  type Profile,
  type ProfilePatch,
} from "./feed";

const PAGE_SIZE = 20;

export const feedKeys = {
  feed: ["social", "feed"] as const,
  profile: (username: string) => ["social", "profile", username] as const,
  me: ["social", "me"] as const,
  badgeProgress: ["social", "badge-progress"] as const,
  userPlaylists: (userId: string) => ["social", "user-playlists", userId] as const,
  follow: (userId: string) => ["social", "follow", userId] as const,
  counts: (userId: string) => ["social", "counts", userId] as const,
};

export function useFeed(filter: FeedFilter = "all") {
  const signedIn = Boolean(useAuth().user?.id);
  return useInfiniteQuery({
    queryKey: [...feedKeys.feed, filter],
    enabled: signedIn,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listFeed({ filter, limit: PAGE_SIZE, before: pageParam as string | undefined }),
    getNextPageParam: (lastPage) =>
      lastPage.length < PAGE_SIZE ? undefined : lastPage[lastPage.length - 1]?.created_at,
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
        .select(PROFILE_COLUMNS)
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as Profile | null) ?? null;
    },
  });
}

/**
 * The signed-in avatar, with the uploaded profile picture first and the auth
 * metadata as a fallback for accounts that have not saved a profile yet.
 */
export function useMyAvatar(): string | null {
  const { user } = useAuth();
  const profile = useMyProfile();
  const metadata = userFromSupabase(user)?.avatarUrl ?? null;
  return profile.data?.avatar_url || metadata;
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

// Likes update every loaded page in place, so the feed never jumps while the
// request is in flight and the count always matches the icon.
export function useTogglePostLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, liked }: { postId: string; liked: boolean }) =>
      setPostLike(postId, liked),
    onMutate: async ({ postId, liked }) => {
      await qc.cancelQueries({ queryKey: feedKeys.feed });
      const snapshot = qc.getQueriesData<{ pages: FeedPost[][]; pageParams: unknown[] }>({
        queryKey: feedKeys.feed,
      });
      qc.setQueriesData<{ pages: FeedPost[][]; pageParams: unknown[] }>(
        { queryKey: feedKeys.feed },
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) =>
                  page.map((post) =>
                    post.id === postId
                      ? {
                          ...post,
                          liked_by_me: liked,
                          like_count: Math.max(0, post.like_count + (liked ? 1 : -1)),
                        }
                      : post,
                  ),
                ),
              }
            : current,
      );
      return { snapshot };
    },
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.snapshot ?? []) qc.setQueryData(key, data);
      toast.error("No se pudo actualizar el me gusta.");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
  });
}

// ---- follows ----------------------------------------------------------------

export function useIsFollowing(userId: string | undefined) {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: feedKeys.follow(userId ?? ""),
    enabled: signedIn && Boolean(userId),
    queryFn: () => isFollowing(userId as string),
  });
}

export function useFollowCounts(userId: string | undefined) {
  return useQuery({
    queryKey: feedKeys.counts(userId ?? ""),
    enabled: Boolean(userId),
    queryFn: () => followerCounts(userId as string),
    staleTime: 60_000,
  });
}

export function useToggleFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, following }: { userId: string; following: boolean }) =>
      setFollow(userId, following),
    onSuccess: (_data, { userId, following }) => {
      toast.success(following ? "Ahora sigues a esta persona" : "Has dejado de seguirla");
      void qc.invalidateQueries({ queryKey: feedKeys.follow(userId) });
      void qc.invalidateQueries({ queryKey: feedKeys.counts(userId) });
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar.");
    },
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
