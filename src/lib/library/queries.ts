import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { catalog, discovery as catalogDiscovery } from "@/lib/catalog/catalog";
import { dedupeTracks, isLowQualityTrack } from "@/lib/music/quality";
import type { SearchAlbumItem, SearchArtistItem } from "@/lib/music/contracts";
import { EMPTY_TASTE, readTaste, writeTaste, type Taste } from "@/lib/taste/taste";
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
  taste: ["taste"] as const,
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

// Discovery is built from real releases (Deezer charts and the artists related to
// what the listener plays) instead of YouTube Music's editorial results, then
// matched to the playable catalog. Everything is filtered for compilations, DJ
// sets and AI uploads.
function shift<T>(items: T[], by: number): T[] {
  if (!items.length) return items;
  const offset = by % items.length;
  return offset ? [...items.slice(offset), ...items.slice(0, offset)] : items;
}

function tracksFromResults(items: SearchResult[]): Track[] {
  return items.flatMap((item) => (item.type === "track" ? [toClientTrack(item)] : []));
}

async function searchTracks(query: string): Promise<Track[]> {
  try {
    const result = await catalog.search(query, "track");
    return dedupeTracks(
      tracksFromResults(result.items).filter((track) => !isLowQualityTrack(track)),
    );
  } catch {
    return [];
  }
}

export function useArtistSearch(query: string) {
  return useQuery({
    queryKey: ["catalog", "artist-search", query],
    enabled: query.trim().length >= 2,
    staleTime: 10 * MIN,
    queryFn: async (): Promise<SearchArtistItem[]> => {
      const result = await catalog.search(query.trim(), "artist");
      return result.items.flatMap((item) => (item.type === "artist" ? [item] : []));
    },
  });
}

// ---- taste -------------------------------------------------------------------

export function useTaste() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.taste, userId],
    enabled: Boolean(userId),
    staleTime: MIN,
    // A missing table must not trap the app in onboarding.
    queryFn: async (): Promise<Taste> =>
      userId ? readTaste().catch(() => ({ ...EMPTY_TASTE, done: true })) : EMPTY_TASTE,
  });
}

export function useSaveTaste() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taste: Taste) => writeTaste(taste),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.taste });
      void qc.invalidateQueries({ queryKey: qk.discovery });
    },
  });
}

export interface TasteProfile {
  artists: string[];
  genres: string[];
  seedIds: string[];
  blocked: Set<string>;
  liked: Set<string>;
}

// The listener's own choices decide what discovery suggests: the artists they
// picked on sign-up, the ones they play and save most, and their styles, minus
// everything they banned.
export function useTasteProfile(): TasteProfile {
  const history = useHistory();
  const liked = useLikedTracks();
  const disliked = useDislikedTracks();
  const taste = useTaste();
  return useMemo<TasteProfile>(() => {
    const blocked = new Set((disliked.data ?? []).map((track) => track.id));
    const saved = new Set((liked.data ?? []).map((track) => track.id));
    const weights = new Map<string, number>();
    const consider = (track: Track, weight: number) => {
      if (!track.id || blocked.has(track.id) || isLowQualityTrack(track)) return;
      for (const name of track.artistList?.map((artist) => artist.name) ??
        track.artists.split(",")) {
        const value = name.trim();
        if (!value || value.toLowerCase() === "unknown artist") continue;
        weights.set(value, (weights.get(value) ?? 0) + weight);
      }
    };
    // Explicit choices come first; playback refines them.
    for (const artist of taste.data?.artists ?? []) {
      const value = artist.name.trim();
      if (value) weights.set(value, (weights.get(value) ?? 0) + 3);
    }
    const recent = (history.data ?? []).filter(
      (entry) => entry.track.id && !blocked.has(entry.track.id),
    );
    recent
      .slice(0, 15)
      .forEach((entry, index) => consider(entry.track, Math.max(0.5, 1 - index * 0.05)));
    for (const track of liked.data ?? []) consider(track, 1.2);
    const artists = [...weights.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);
    const seedIds = recent.slice(0, 2).map((entry) => entry.track.id);
    return {
      artists,
      genres: (taste.data?.genres ?? []).slice(0, 3),
      seedIds,
      blocked,
      liked: saved,
    };
  }, [history.data, liked.data, disliked.data, taste.data]);
}

export function useDiscoveryTracks(rotation = 0) {
  const taste = useTasteProfile();
  const key = `${taste.artists.join("~")}|${taste.genres.join(",")}|${taste.seedIds.join(",")}`;
  const query = useQuery({
    queryKey: [...qk.discovery, key],
    staleTime: 30 * MIN,
    queryFn: async (): Promise<Track[]> => {
      try {
        const result = await catalogDiscovery({
          artists: taste.artists.slice(0, 2),
          genres: taste.genres,
          seeds: taste.seedIds,
          limit: 14,
        });
        const tracks = dedupeTracks(result.items.map(toClientTrack).filter((track) => track.id));
        if (tracks.length) return tracks;
      } catch {
        // The external catalog can be unreachable; fall back to a plain search.
      }
      return searchTracks(taste.artists[0] ?? "top hits");
    },
  });
  const data = useMemo(() => {
    const items = (query.data ?? []).filter((track) => !taste.blocked.has(track.id));
    const fresh = items.filter((track) => !taste.liked.has(track.id));
    const capped = (tracks: Track[]) => {
      const counts = new Map<string, number>();
      const out: Track[] = [];
      for (const track of tracks) {
        const artist = (track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "")
          .trim()
          .toLowerCase();
        const count = counts.get(artist) ?? 0;
        if (count >= 2) continue;
        counts.set(artist, count + 1);
        out.push(track);
      }
      return out;
    };
    return capped(shift(fresh.length ? fresh : items, rotation * 3)).slice(0, 10);
  }, [query.data, taste, rotation]);
  return {
    data,
    isLoading: query.isLoading && !data.length,
    isError: query.isError,
    refetch: query.refetch,
  };
}

// Album shelf taken from the discovery tracks themselves, so it reflects the
// listener's taste instead of editorial compilation albums.
export function useDiscoveryAlbums() {
  const discovery = useDiscoveryTracks();
  const data = useMemo<SearchAlbumItem[]>(() => {
    const seen = new Set<string>();
    const albums: SearchAlbumItem[] = [];
    for (const track of discovery.data) {
      const album = track.album;
      if (!album?.id || !album.title || seen.has(album.id)) continue;
      seen.add(album.id);
      const item: SearchAlbumItem = {
        type: "album",
        id: album.id,
        title: album.title,
        artists: (track.artistList ?? []).map((artist) => ({
          id: artist.id ?? "",
          name: artist.name,
        })),
      };
      if (track.coverUrl) item.cover = { url: track.coverUrl, width: 500, height: 500 };
      albums.push(item);
    }
    return albums.slice(0, 8);
  }, [discovery.data]);
  return { data, isLoading: discovery.isLoading, isError: discovery.isError };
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
    const capByArtist = (tracks: Track[], maxPerArtist = 3): Track[] => {
      const counts = new Map<string, number>();
      const out: Track[] = [];
      for (const track of tracks) {
        const artist = (track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "")
          .trim()
          .toLowerCase();
        const count = counts.get(artist) ?? 0;
        if (count >= maxPerArtist) continue;
        counts.set(artist, count + 1);
        out.push(track);
      }
      return out;
    };
    const chunks: Array<{ id: string; title: string; description: string; tracks: Track[] }> = [];
    if (base.length) {
      chunks.push({
        id: "daily",
        title: "Daily Mix",
        description: "Tu mezcla de hoy, renovada cada día.",
        tracks: capByArtist(base, 3).slice(0, 18),
      });
    }
    if (base.length > 18) {
      chunks.push({
        id: "discovery",
        title: "Descubrimiento",
        description: "Un paso más allá de lo habitual.",
        tracks: capByArtist(base.slice(18), 3).slice(0, 14),
      });
    }
    if (favorites.length) {
      chunks.push({
        id: "favorites",
        title: "Tus favoritas",
        description: "Las canciones que guardaste, en un solo sitio.",
        tracks: capByArtist(favorites, 4).slice(0, 20),
      });
    }
    // Mixes by your most played artists: grouped from discovery + favorites.
    const byArtist = new Map<string, Track[]>();
    for (const track of [...base, ...favorites]) {
      const artist = (track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "").trim();
      if (!artist) continue;
      const group = byArtist.get(artist);
      if (group) group.push(track);
      else byArtist.set(artist, [track]);
    }
    [...byArtist.entries()]
      .filter(([, tracks]) => tracks.length >= 4)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 3)
      .forEach(([artist, tracks]) => {
        chunks.push({
          id: `artist-${artist.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          title: `Mix de ${artist}`,
          description: `Las canciones de ${artist} y parecidas.`,
          tracks: capByArtist(tracks, 4).slice(0, 16),
        });
      });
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
  const disliked = useDislikedTracks();
  const tracks = useMemo<Track[]>(() => {
    const blocked = new Set((disliked.data ?? []).map((track) => track.id));
    const out: Track[] = [];
    const seen = new Set<string>();
    for (const entry of query.data ?? []) {
      if (!entry.track.id || seen.has(entry.track.id) || blocked.has(entry.track.id)) continue;
      seen.add(entry.track.id);
      out.push(entry.track);
      if (out.length >= 30) break;
    }
    return out;
  }, [query.data, disliked.data]);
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
      void qc.invalidateQueries({ queryKey: ["social"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "No se pudo crear la lista."),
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
