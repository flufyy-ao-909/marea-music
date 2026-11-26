import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { catalog } from "@/lib/catalog/catalog";
import { liner } from "@/lib/liner/endpoints";
import { toClientTrack, type Track } from "@/lib/liner/model";
import { useAuth } from "@/lib/auth/use-auth";
import {
  readLibrary,
  playlistView,
  type LibraryPlaylist,
  type SavedItem,
  type SavedType,
} from "./store";
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  removeFromPlaylist,
  toggleLike,
  toggleSaved,
} from "./actions";

const MIN = 60_000;

export const qk = {
  popular: ["liner", "popular"] as const,
  popularAlbums: ["liner", "popular-albums"] as const,
  mostSaved: ["liner", "most-saved"] as const,
  library: ["library"] as const,
  liked: ["library", "liked"] as const,
  history: ["library", "history"] as const,
  playlists: ["library", "playlists"] as const,
  playlist: (id: string) => ["library", "playlist", id] as const,
  saved: (type: SavedType) => ["library", "saved", type] as const,
};

export interface DailyMix {
  id: string;
  title: string;
  description: string;
  artists: string[];
  coverUrl: string;
  tracks: Track[];
}

function uniqueArtists(tracks: Track[]): string[] {
  const names = new Set<string>();
  for (const track of tracks) {
    for (const name of track.artistList?.map((artist) => artist.name) ?? track.artists.split(",")) {
      const value = name.trim();
      if (value && value.toLowerCase() !== "unknown") names.add(value);
      if (names.size >= 4) return [...names];
    }
  }
  return [...names];
}

function useUserId(): string | null {
  return useAuth().user?.id ?? null;
}

// ---- public catalog ---------------------------------------------------------

export function usePopularTracks() {
  return useQuery({
    queryKey: qk.popular,
    staleTime: 10 * MIN,
    queryFn: async () =>
      (await liner.popularTracks("7d", 30)).items.map((item) => toClientTrack(item.track)),
  });
}

export function usePopularAlbums() {
  return useQuery({
    queryKey: qk.popularAlbums,
    staleTime: 10 * MIN,
    queryFn: async () => (await liner.popularAlbums("7d", 20)).items,
  });
}

export function useMostSaved() {
  return useQuery({
    queryKey: qk.mostSaved,
    staleTime: 10 * MIN,
    queryFn: async () => (await liner.mostSaved(20)).items,
  });
}

// A local first set of mixes: discovery from the public chart plus the user's
// saved songs. The account-backed recommendation service can replace this later.
export function useDailyMixes() {
  const popular = usePopularTracks();
  const liked = useLikedTracks();
  const data = useMemo<DailyMix[]>(() => {
    const base = popular.data ?? [];
    const favorites = liked.data ?? [];
    const chunks: Array<{ title: string; description: string; tracks: Track[] }> = [];
    if (base.length) {
      chunks.push({
        title: "Para ti",
        description: "Lo que está sonando esta semana.",
        tracks: base.slice(0, 16),
      });
    }
    if (base.length > 16) {
      chunks.push({
        title: "Descubrimiento",
        description: "Un paso más allá de lo habitual.",
        tracks: base.slice(16, 30),
      });
    }
    if (favorites.length) {
      chunks.push({
        title: "Tus favoritas",
        description: "Las canciones que guardaste, en un solo sitio.",
        tracks: favorites.slice(0, 20),
      });
    }
    if (!chunks.length && favorites.length) {
      chunks.push({
        title: "Tus favoritas",
        description: "Tu biblioteca.",
        tracks: favorites.slice(0, 20),
      });
    }
    return chunks
      .filter((mix) => mix.tracks.length)
      .map((mix, index) => ({
        id: `local-${index}-${mix.title.toLowerCase().replace(/\s+/g, "-")}`,
        ...mix,
        artists: uniqueArtists(mix.tracks),
        coverUrl: mix.tracks[0]?.coverUrl ?? "",
      }));
  }, [popular.data, liked.data]);

  return {
    data,
    isLoading: popular.isLoading && !data.length,
    isError: popular.isError,
    refetch: popular.refetch,
  };
}

// ---- library ----------------------------------------------------------------

export function useLikedTracks() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.liked, userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async (): Promise<Track[]> => (userId ? readLibrary(userId).liked : []),
  });
}

export function useIsLiked(id: string | undefined): boolean {
  const { data } = useLikedTracks();
  return Boolean(id && data?.some((track) => track.id === id));
}

export function useToggleLike() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ track, liked }: { track: Track; liked: boolean }) => {
      if (!userId) throw new Error("Inicia sesión para guardar canciones.");
      toggleLike(userId, track, liked);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: () => toast.error("No se pudo actualizar Me gusta."),
  });
}

export function useHistory() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.history, userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async () => (userId ? readLibrary(userId).history : []),
  });
}

export function useRecentTracks() {
  const query = useHistory();
  const tracks: Track[] = [];
  const seen = new Set<string>();
  for (const entry of query.data ?? []) {
    if (!entry.track.id || seen.has(entry.track.id)) continue;
    seen.add(entry.track.id);
    tracks.push(entry.track);
    if (tracks.length >= 30) break;
  }
  return { ...query, tracks };
}

export function usePlaylists() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.playlists, userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async (): Promise<LibraryPlaylist[]> =>
      userId ? readLibrary(userId).playlists.map(playlistView) : [],
  });
}

export function usePlaylist(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.playlist(id), userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async () => {
      if (!userId) return undefined;
      const playlist = readLibrary(userId).playlists.find((item) => item.id === id);
      if (!playlist) return undefined;
      const view = playlistView(playlist);
      return {
        playlist: view,
        tracks: view.items.map((item) => ({ ...item.track, playlistItemId: item.id })),
      };
    },
  });
}

export function useSaved(type: SavedType) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.saved(type), userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async (): Promise<SavedItem[]> => (userId ? readLibrary(userId).saved[type] : []),
  });
}

export function useToggleSaved(type: SavedType) {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      saved,
      snapshot,
    }: {
      id: string;
      saved: boolean;
      snapshot: Record<string, unknown>;
    }) => {
      if (!userId) throw new Error("Inicia sesión para guardar en tu biblioteca.");
      toggleSaved(userId, type, { id, saved, snapshot });
    },
    onSuccess: (_data, { saved }) => {
      toast.success(saved ? "Quitado de tu biblioteca" : "Guardado en tu biblioteca");
    },
    onError: () => toast.error("No se pudo actualizar tu biblioteca."),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
  });
}

export function useCreatePlaylist() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (title: string) => {
      if (!userId) throw new Error("Inicia sesión para crear listas.");
      return createPlaylist(userId, title);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: () => toast.error("No se pudo crear la lista."),
  });
}

export function useAddToPlaylist() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      playlistId,
      track,
    }: {
      playlistId: string;
      track: Track;
      title: string;
    }) => {
      if (!userId) throw new Error("Inicia sesión para añadir canciones.");
      addToPlaylist(userId, playlistId, track);
    },
    onSuccess: (_data, { title }) => {
      toast.success(`Añadida a ${title}`);
    },
    onError: () => toast.error("No se pudo añadir a la lista."),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
  });
}

export function useRemoveFromPlaylist(playlistId: string) {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => {
      if (!userId) throw new Error("Inicia sesión para editar listas.");
      removeFromPlaylist(userId, playlistId, itemId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: () => toast.error("No se pudo quitar de la lista."),
  });
}

export function useDeletePlaylist() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (playlistId: string) => {
      if (!userId) throw new Error("Inicia sesión para editar listas.");
      deletePlaylist(userId, playlistId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: () => toast.error("No se pudo eliminar la lista."),
  });
}

// ---- catalog ----------------------------------------------------------------

export function useSearch(q: string) {
  return useQuery({
    queryKey: ["catalog", "search", q],
    enabled: q.trim().length > 0,
    staleTime: 5 * MIN,
    queryFn: () => catalog.search(q.trim(), "all"),
  });
}

export function useAlbum(id: string) {
  return useQuery({
    queryKey: ["catalog", "album", id],
    staleTime: 30 * MIN,
    queryFn: () => catalog.album(id),
  });
}

export function useArtist(id: string) {
  return useQuery({
    queryKey: ["catalog", "artist", id],
    staleTime: 30 * MIN,
    queryFn: () => catalog.artist(id),
  });
}

export function useCatalogPlaylist(id: string) {
  return useQuery({
    queryKey: ["catalog", "playlist", id],
    staleTime: 30 * MIN,
    queryFn: () => catalog.playlist(id),
  });
}
