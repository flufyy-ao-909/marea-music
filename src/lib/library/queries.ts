import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { catalog } from "@/lib/catalog/catalog";
import { toClientTrack, type Track } from "@/lib/music/model";
import type { SearchResult } from "@/lib/music/contracts";
import { useAuth } from "@/lib/auth/use-auth";
import { readLibrary, type LibraryPlaylist, type SavedItem, type SavedType } from "./store";
import {
  addCloudTrack,
  createCloudPlaylist,
  deleteCloudPlaylist,
  getCloudPlaylist,
  importDeviceItems,
  importDevicePlaylists,
  listCloudDislikes,
  listCloudLikes,
  listCloudPlaylists,
  listCloudSaved,
  removeCloudTrack,
  setCloudDislike,
  setCloudDislikesMany,
  setCloudLike,
  setCloudSaved,
} from "./cloud";
import { savedItem } from "./actions";

const MIN = 60_000;

export const qk = {
  discovery: ["catalog", "discovery"] as const,
  discoveryAlbums: ["catalog", "discovery-albums"] as const,
  library: ["library"] as const,
  liked: ["library", "liked"] as const,
  disliked: ["library", "disliked"] as const,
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

// ---- discovery ---------------------------------------------------------------

// Marea has no recommendation backend yet. The home page rotates a small set of
// editorial searches against YouTube Music; the result is cached for a while and
// no third-party account is involved.
const DISCOVERY_SEEDS = [
  "éxitos pop",
  "nuevos lanzamientos",
  "indie alternativo",
  "electrónica",
  "latin hits",
  "hip hop",
];

function discoverySeed(offset = 0): string {
  const index = (new Date().getUTCDate() + offset) % DISCOVERY_SEEDS.length;
  return DISCOVERY_SEEDS[index] ?? DISCOVERY_SEEDS[0]!;
}

function shift<T>(items: T[], by: number): T[] {
  if (!items.length) return items;
  const offset = by % items.length;
  return offset ? [...items.slice(offset), ...items.slice(0, offset)] : items;
}

function tracksFromResults(items: SearchResult[]): Track[] {
  return items.flatMap((item) => (item.type === "track" ? [toClientTrack(item)] : []));
}

async function searchTracks(query: string): Promise<Track[]> {
  const first = await catalog.search(query, "track");
  const tracks = tracksFromResults(first.items);
  if (tracks.length) return tracks;
  return tracksFromResults((await catalog.search("top hits", "track")).items);
}

export function useDiscoveryTracks(rotation = 0) {
  const seed = discoverySeed(rotation);
  return useQuery({
    queryKey: [...qk.discovery, seed],
    staleTime: 30 * MIN,
    queryFn: () => searchTracks(seed),
  });
}

export function useDiscoveryAlbums() {
  const seed = discoverySeed();
  return useQuery({
    queryKey: [...qk.discoveryAlbums, seed],
    staleTime: 30 * MIN,
    queryFn: async () => {
      const first = await catalog.search(seed, "album");
      const albums = first.items.filter((item) => item.type === "album");
      if (albums.length) return albums;
      return (await catalog.search("nuevos álbumes", "album")).items.filter(
        (item) => item.type === "album",
      );
    },
  });
}

// A local first set of mixes: discovery from today's search plus the user's
// saved songs. The account-backed recommendation service can replace this later.
export function useDailyMixes(rotation = 0) {
  const popular = useDiscoveryTracks(rotation);
  const liked = useLikedTracks();
  const disliked = useDislikedTracks();
  const data = useMemo<DailyMix[]>(() => {
    const blocked = new Set((disliked.data ?? []).map((track) => track.id));
    const base = shift(popular.data ?? [], rotation * 5).filter((track) => !blocked.has(track.id));
    const favorites = (liked.data ?? []).filter((track) => !blocked.has(track.id));
    const chunks: Array<{ id: string; title: string; description: string; tracks: Track[] }> = [];
    if (base.length) {
      chunks.push({
        id: "daily",
        title: "Daily Mix",
        description: "Tu mezcla de hoy, renovada cada día.",
        tracks: base.slice(0, 18),
      });
    }
    if (base.length > 18) {
      chunks.push({
        id: "discovery",
        title: "Descubrimiento",
        description: "Un paso más allá de lo habitual.",
        tracks: base.slice(18, 32),
      });
    }
    if (favorites.length) {
      chunks.push({
        id: "favorites",
        title: "Tus favoritas",
        description: "Las canciones que guardaste, en un solo sitio.",
        tracks: favorites.slice(0, 20),
      });
    }
    return chunks
      .filter((mix) => mix.tracks.length)
      .map((mix) => ({
        ...mix,
        artists: uniqueArtists(mix.tracks),
        coverUrl: mix.tracks[0]?.coverUrl ?? "",
      }));
  }, [popular.data, liked.data, disliked.data, rotation]);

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
    staleTime: 0,
    queryFn: async (): Promise<Track[]> => {
      if (!userId) return [];
      await importDeviceItems(userId);
      return listCloudLikes();
    },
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
      await setCloudLike(track, liked);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
      void qc.invalidateQueries({ queryKey: ["social"] });
    },
    onError: () => toast.error("No se pudo actualizar Me gusta."),
  });
}

export function useDislikedTracks() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.disliked, userId],
    enabled: Boolean(userId),
    staleTime: 0,
    queryFn: async (): Promise<Track[]> => (userId ? listCloudDislikes() : []),
  });
}

export function useIsDisliked(id: string | undefined): boolean {
  const { data } = useDislikedTracks();
  return Boolean(id && data?.some((track) => track.id === id));
}

export function useDislikeMany() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tracks, disliked }: { tracks: Track[]; disliked?: boolean }) => {
      if (!userId) throw new Error("Inicia sesión para personalizar tus mixes.");
      return setCloudDislikesMany(tracks, disliked ?? false);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar No me gusta.");
    },
  });
}

export function useToggleDislike() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ track, disliked }: { track: Track; disliked: boolean }) => {
      if (!userId) throw new Error("Inicia sesión para personalizar tus mixes.");
      await setCloudDislike(track, disliked);
    },
    onSuccess: (_data, { disliked }) => {
      toast.success(
        disliked ? "Volverá a aparecer en tus mixes" : "No volverá a aparecer en tus mixes",
      );
      void qc.invalidateQueries({ queryKey: qk.library });
    },
    onError: () => toast.error("No se pudo actualizar No me gusta."),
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
    staleTime: 0,
    queryFn: async (): Promise<LibraryPlaylist[]> => {
      if (!userId) return [];
      await importDevicePlaylists(userId);
      return listCloudPlaylists();
    },
  });
}

export function usePlaylist(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.playlist(id), userId],
    enabled: Boolean(userId),
    staleTime: 0,
    queryFn: async () => {
      if (!userId) return undefined;
      return getCloudPlaylist(id);
    },
  });
}

export function useSaved(type: SavedType) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.saved(type), userId],
    enabled: Boolean(userId),
    staleTime: 0,
    queryFn: async (): Promise<SavedItem[]> => {
      if (!userId) return [];
      await importDeviceItems(userId);
      return listCloudSaved(type);
    },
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
      await setCloudSaved(type, savedItem(type, { ...snapshot, id }), saved);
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
    mutationFn: async (title: string): Promise<LibraryPlaylist> => {
      if (!userId) throw new Error("Inicia sesión para crear listas.");
      return createCloudPlaylist(title);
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
      await addCloudTrack(playlistId, track);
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
      await removeCloudTrack(itemId);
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
      await deleteCloudPlaylist(playlistId);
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
