import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/use-auth";
import type { Track } from "@/lib/music/model";
import { getSupabase } from "@/lib/auth/client";
import { socialKeys } from "./queries";
import {
  deletePost,
  getProfileByUsername,
  listFeed,
  listUserPublicPlaylists,
  publishPost,
  setPostLike,
  updateProfile,
  type Profile,
  type ProfilePatch,
} from "./feed";

export const feedKeys = {
  feed: ["social", "feed"] as const,
  profile: (username: string) => ["social", "profile", username] as const,
  me: ["social", "me"] as const,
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
        .select("id, username, display_name, avatar_url, bio, accent, banner_url, role, created_at")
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
      void qc.invalidateQueries({ queryKey: socialKeys.people });
      void qc.invalidateQueries({ queryKey: feedKeys.feed });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el perfil.");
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

export function useUserPublicPlaylists(userId: string | undefined) {
  return useQuery({
    queryKey: feedKeys.userPlaylists(userId ?? ""),
    enabled: Boolean(userId),
    queryFn: () => listUserPublicPlaylists(userId as string),
    staleTime: 30_000,
  });
}
