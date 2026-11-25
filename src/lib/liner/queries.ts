// TanStack Query hooks for Liner account data and the public catalog. Everything here
// depends on the browser-held Liner session, so it runs client-side only.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { liner, type CollectionType } from "./endpoints";
import { catalog } from "@/lib/catalog/catalog";
import { coverOf, toClientTrack, type Track } from "./model";
import type { Cover, LikedTracksPage } from "./contracts";

export const qk = {
  mixes: ["liner", "mixes"] as const,
  popular: ["liner", "popular"] as const,
  popularAlbums: ["liner", "popular-albums"] as const,
  mostSaved: ["liner", "most-saved"] as const,
  history: ["liner", "history"] as const,
  playlists: ["liner", "playlists"] as const,
  playlist: (id: string) => ["liner", "playlist", id] as const,
  liked: ["liner", "liked"] as const,
  saved: (type: CollectionType) => ["liner", "saved", type] as const,
};

const MIN = 60_000;

export interface DailyMix {
  id: string;
  title: string;
  description: string;
  artists: string[];
  coverUrl: string;
  tracks: Track[];
}

export function useDailyMixes() {
  return useQuery({
    queryKey: qk.mixes,
    staleTime: 10 * MIN,
    queryFn: async (): Promise<DailyMix[]> => {
      const res = await liner.dailyMixes();
      return (res.items ?? []).map((mix) => {
        const tracks = (mix.tracks ?? []).map(toClientTrack);
        const names = new Set<string>();
        for (const n of [...(mix.clusterArtists ?? []), ...tracks.flatMap((t) => t.artistList?.map((a) => a.name) ?? [t.artists])]) {
          const v = n?.trim();
          if (v && v.toLowerCase() !== "unknown" && names.size < 4) names.add(v);
        }
        return {
          id: mix.id,
          title: mix.title,
          description: mix.description,
          artists: [...names],
          coverUrl: coverOf(mix.cover) || tracks[0]?.coverUrl || "",
          tracks,
        };
      });
    },
  });
}

export function usePopularTracks() {
  return useQuery({
    queryKey: qk.popular,
    staleTime: 10 * MIN,
    queryFn: async () => (await liner.popularTracks("7d", 30)).items.map((i) => toClientTrack(i.track)),
  });
}

export function usePopularAlbums() {
  return useQuery({ queryKey: qk.popularAlbums, staleTime: 10 * MIN, queryFn: async () => (await liner.popularAlbums("7d", 20)).items });
}

export function useMostSaved() {
  return useQuery({ queryKey: qk.mostSaved, staleTime: 10 * MIN, queryFn: async () => (await liner.mostSaved(20)).items });
}

export function useHistory() {
  return useQuery({
    queryKey: qk.history,
    staleTime: MIN,
    queryFn: async () => (await liner.history(50)).items,
  });
}

// "Jump back in": distinct recently played songs.
export function useRecentTracks() {
  const q = useHistory();
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const item of q.data ?? []) {
    const t = toClientTrack(item.track);
    if (t.id && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
  }
  return { ...q, tracks };
}

export function usePlaylists() {
  return useQuery({ queryKey: qk.playlists, staleTime: MIN, queryFn: async () => (await liner.playlists()).items });
}

export function usePlaylist(id: string) {
  return useQuery({
    queryKey: qk.playlist(id),
    staleTime: 30_000,
    queryFn: async () => {
      const res = await liner.playlist(id);
      return {
        playlist: res.playlist,
        tracks: res.items.map((item) => ({ ...toClientTrack(item.track), playlistItemId: item.id })),
      };
    },
  });
}

async function loadAllLiked(): Promise<Track[]> {
  const out: Track[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res: LikedTracksPage = await liner.likedTracks(100, cursor);
    out.push(...res.items.map((i) => toClientTrack(i.track)));
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return out;
}

export function useLikedTracks() {
  return useQuery({ queryKey: qk.liked, staleTime: 2 * MIN, queryFn: loadAllLiked });
}

export function useIsLiked(id: string | undefined): boolean {
  const { data } = useLikedTracks();
  return !!id && !!data?.some((t) => t.id === id);
}

export function useToggleLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ track, liked }: { track: Track; liked: boolean }) => {
      if (liked) await liner.unlike(track.id);
      else await liner.like(track);
    },
    onMutate: async ({ track, liked }) => {
      await qc.cancelQueries({ queryKey: qk.liked });
      const prev = qc.getQueryData<Track[]>(qk.liked);
      qc.setQueryData<Track[]>(qk.liked, (old = []) =>
        liked ? old.filter((t) => t.id !== track.id) : [track, ...old.filter((t) => t.id !== track.id)],
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.liked, ctx.prev);
      toast.error("No se pudo actualizar Me gusta.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.liked }),
  });
}

export interface SavedItem {
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  savedAt?: string;
}

const singular = { albums: "album", artists: "artist", playlists: "playlist" } as const;

export function useSaved(type: CollectionType) {
  return useQuery({
    queryKey: qk.saved(type),
    staleTime: 2 * MIN,
    queryFn: async (): Promise<SavedItem[]> => {
      const res = await liner.savedCollections(type);
      return res.items.flatMap((entry) => {
        const e = entry as Record<string, unknown>;
        const v = (e[singular[type]] ?? e) as Record<string, unknown>;
        if (typeof v["id"] !== "string") return [];
        const title = String((type === "artists" ? v["name"] : v["title"]) ?? v["name"] ?? v["title"] ?? "");
        const count = typeof v["trackCount"] === "number" ? `${v["trackCount"]} canciones` : "";
        const subtitle =
          type === "artists" ? "Artista" : type === "playlists" ? String(v["author"] ?? "") || count || "Lista" : [v["year"], count].filter(Boolean).join(" · ");
        return [{
          id: v["id"],
          title,
          subtitle,
          coverUrl: coverOf(v["cover"] as Cover | undefined),
          ...(typeof e["savedAt"] === "string" ? { savedAt: e["savedAt"] } : {}),
        }];
      });
    },
  });
}

export function useToggleSaved(type: CollectionType) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, saved, snapshot }: { id: string; saved: boolean; snapshot: Record<string, unknown> }) => {
      if (saved) await liner.removeCollection(type, id);
      else await liner.saveCollection(type, id, snapshot);
    },
    onSuccess: (_d, { saved }) => {
      toast.success(saved ? "Quitado de tu biblioteca" : "Guardado en tu biblioteca");
    },
    onError: () => toast.error("No se pudo actualizar tu biblioteca."),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.saved(type) }),
  });
}

export function useCreatePlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (title: string) => liner.createPlaylist({ title }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.playlists }),
    onError: () => toast.error("No se pudo crear la lista."),
  });
}

export function useAddToPlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ playlistId, track }: { playlistId: string; track: Track; title: string }) => liner.addToPlaylist(playlistId, track),
    onSuccess: (_d, { playlistId, title }) => {
      toast.success(`Añadida a ${title}`);
      void qc.invalidateQueries({ queryKey: qk.playlist(playlistId) });
      void qc.invalidateQueries({ queryKey: qk.playlists });
    },
    onError: () => toast.error("No se pudo añadir a la lista."),
  });
}

export function useRemoveFromPlaylist(playlistId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => liner.removeFromPlaylist(playlistId, itemId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.playlist(playlistId) });
      void qc.invalidateQueries({ queryKey: qk.playlists });
    },
    onError: () => toast.error("No se pudo quitar de la lista."),
  });
}

// ---- catalog --------------------------------------------------------------
export function useSearch(q: string) {
  return useQuery({
    queryKey: ["catalog", "search", q],
    enabled: q.trim().length > 0,
    staleTime: 5 * MIN,
    queryFn: () => catalog.search(q.trim(), "all"),
  });
}

export function useAlbum(id: string) {
  return useQuery({ queryKey: ["catalog", "album", id], staleTime: 30 * MIN, queryFn: () => catalog.album(id) });
}

export function useArtist(id: string) {
  return useQuery({ queryKey: ["catalog", "artist", id], staleTime: 30 * MIN, queryFn: () => catalog.artist(id) });
}

export function useCatalogPlaylist(id: string) {
  return useQuery({ queryKey: ["catalog", "playlist", id], staleTime: 30 * MIN, queryFn: () => catalog.playlist(id) });
}
