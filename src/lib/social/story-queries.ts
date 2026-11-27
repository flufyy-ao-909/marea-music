import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/use-auth";
import type { Track } from "@/lib/music/model";
import {
  deleteStory,
  listConversations,
  listStories,
  listThread,
  markThreadRead,
  publishStory,
  sendMessage,
} from "./stories";

export const storyKeys = {
  stories: ["social", "stories"] as const,
  conversations: ["social", "conversations"] as const,
  thread: (id: string) => ["social", "thread", id] as const,
};

export function useStories() {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: storyKeys.stories,
    enabled: signedIn,
    queryFn: () => listStories(),
    staleTime: 30_000,
  });
}

export function usePublishStory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { caption: string; imageUrl?: string | null; track?: Track | null }) =>
      publishStory(input),
    onSuccess: () => {
      toast.success("Historia publicada, dura 24 h");
      void qc.invalidateQueries({ queryKey: storyKeys.stories });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo publicar la historia.");
    },
  });
}

export function useDeleteStory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteStory(id),
    onSuccess: () => {
      toast.success("Historia borrada");
      void qc.invalidateQueries({ queryKey: storyKeys.stories });
    },
    onError: () => toast.error("No se pudo borrar la historia."),
  });
}

export function useConversations() {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: storyKeys.conversations,
    enabled: signedIn,
    queryFn: () => listConversations(),
    refetchInterval: 30_000,
  });
}

export function useThread(otherId: string | null) {
  return useQuery({
    queryKey: storyKeys.thread(otherId ?? ""),
    enabled: Boolean(otherId),
    queryFn: () => listThread(otherId as string),
    refetchInterval: 15_000,
  });
}

export function useSendMessage(otherId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => sendMessage(otherId as string, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: storyKeys.thread(otherId ?? "") });
      void qc.invalidateQueries({ queryKey: storyKeys.conversations });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el mensaje.");
    },
  });
}

export function useMarkThreadRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (otherId: string) => markThreadRead(otherId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: storyKeys.conversations });
    },
  });
}
