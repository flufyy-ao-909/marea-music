import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Track } from "@/lib/music/model";
import { useAuth } from "@/lib/auth/use-auth";
import {
  addSharedTrack,
  createSharedPlaylist,
  deleteSharedPlaylist,
  getSharedMembers,
  getSharedPlaylist,
  getSharedTracks,
  listPeople,
  listPublicPlaylists,
  listSharedPlaylists,
  removePlaylistMember,
  removeSharedTrack,
  sharePlaylist,
  updateSharedPlaylist,
  type MemberRole,
  type SharedPlaylist,
  type SharedTrackRow,
} from "./api";

export const socialKeys = {
  all: ["social"] as const,
  playlists: ["social", "playlists"] as const,
  playlist: (id: string) => ["social", "playlist", id] as const,
  people: ["social", "people"] as const,
  publicPlaylists: ["social", "public"] as const,
};

function useSignedIn(): boolean {
  return Boolean(useAuth().user?.id);
}

export function useSharedPlaylists() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: socialKeys.playlists,
    enabled: signedIn,
    queryFn: listSharedPlaylists,
    staleTime: 15_000,
  });
}

export function useSharedPlaylist(id: string) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: socialKeys.playlist(id),
    enabled: signedIn && Boolean(id),
    queryFn: async () => {
      const playlist = await getSharedPlaylist(id);
      if (!playlist) return null;
      const [tracks, members] = await Promise.all([getSharedTracks(id), getSharedMembers(id)]);
      return { playlist, tracks, members };
    },
  });
}

export function usePeople() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: socialKeys.people,
    enabled: signedIn,
    queryFn: listPeople,
    staleTime: 60_000,
  });
}

export function usePublicPlaylists() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: socialKeys.publicPlaylists,
    enabled: signedIn,
    queryFn: listPublicPlaylists,
    staleTime: 30_000,
  });
}

function useInvalidate(id?: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: socialKeys.playlists });
    void qc.invalidateQueries({ queryKey: socialKeys.publicPlaylists });
    if (id) void qc.invalidateQueries({ queryKey: socialKeys.playlist(id) });
  };
}

export function useCreateSharedPlaylist() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ title, isPublic = false }: { title: string; isPublic?: boolean }) =>
      createSharedPlaylist(title, isPublic),
    onSuccess: (playlist: SharedPlaylist) => {
      toast.success(`Lista “${playlist.title}” creada`);
      invalidate();
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la lista.");
    },
  });
}

export function useAddSharedTrack(playlistId: string) {
  const invalidate = useInvalidate(playlistId);
  return useMutation({
    mutationFn: ({ track }: { track: Track }) => addSharedTrack(playlistId, track),
    onSuccess: () => {
      toast.success("Añadida a la lista");
      invalidate();
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo añadir la canción.");
    },
  });
}

export function useRemoveSharedTrack(playlistId: string) {
  const invalidate = useInvalidate(playlistId);
  return useMutation({
    mutationFn: (row: SharedTrackRow) => removeSharedTrack(row.id),
    onSuccess: () => invalidate(),
    onError: () => toast.error("No se pudo quitar la canción."),
  });
}

export function useUpdateSharedPlaylist(playlistId: string) {
  const invalidate = useInvalidate(playlistId);
  return useMutation({
    mutationFn: (patch: { title?: string; description?: string; is_public?: boolean }) =>
      updateSharedPlaylist(playlistId, patch),
    onSuccess: () => invalidate(),
    onError: () => toast.error("No se pudo actualizar la lista."),
  });
}

export function useDeleteSharedPlaylist() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteSharedPlaylist(id),
    onSuccess: () => {
      toast.success("Lista eliminada");
      invalidate();
    },
    onError: () => toast.error("No se pudo eliminar la lista."),
  });
}

export function useSharePlaylist(playlistId: string) {
  const invalidate = useInvalidate(playlistId);
  return useMutation({
    mutationFn: ({ identifier, role }: { identifier: string; role: MemberRole }) =>
      sharePlaylist(playlistId, identifier, role),
    onSuccess: (person) => {
      toast.success(`Lista compartida con @${person.username}`);
      invalidate();
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : "";
      toast.error(
        /no user found/i.test(message)
          ? "No existe ningún usuario con ese nombre o correo."
          : "No se pudo compartir la lista.",
      );
    },
  });
}

export function useRemoveMember(playlistId: string) {
  const invalidate = useInvalidate(playlistId);
  return useMutation({
    mutationFn: (userId: string) => removePlaylistMember(playlistId, userId),
    onSuccess: () => {
      toast.success("Acceso retirado");
      invalidate();
    },
    onError: () => toast.error("No se pudo quitar el acceso."),
  });
}
