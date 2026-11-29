// Radio stations built from the public catalog: each one starts from a real
// seed track so YouTube Music's own radio keeps the set flowing, and falls back
// to the discovery service when that radio is unavailable.
import { useQuery } from "@tanstack/react-query";
import { catalog, discovery as catalogDiscovery } from "@/lib/catalog/catalog";
import { dedupeTracks, isLowQualityTrack } from "@/lib/music/quality";
import { toClientTrack, type Track } from "@/lib/music/model";

export interface RadioStation {
  id: string;
  title: string;
  description: string;
  /** Query used to find the first playable track. */
  seed: string;
  /** Deezer genre id used when the radio cannot be resolved. */
  genre: string;
  artists: string[];
  accent: string;
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    id: "pop",
    title: "Pop del momento",
    description: "Los estribillos que no se van de la cabeza.",
    seed: "pop hits",
    genre: "132",
    artists: [],
    accent: "#d7ff5c",
  },
  {
    id: "latino",
    title: "Latino",
    description: "Reggaetón, pop latino y perreo suave.",
    seed: "reggaeton hits",
    genre: "122",
    artists: [],
    accent: "#ff8a5c",
  },
  {
    id: "urbano",
    title: "Urbano",
    description: "Hip-hop y trap, de lo nuevo a lo clásico.",
    seed: "hip hop hits",
    genre: "116",
    artists: [],
    accent: "#b6a8ff",
  },
  {
    id: "indie",
    title: "Indie",
    description: "Guitarras, sintetizadores y voces raras.",
    seed: "indie alternative hits",
    genre: "85",
    artists: [],
    accent: "#7fe0c8",
  },
  {
    id: "rock",
    title: "Rock",
    description: "Riffs para subir el volumen.",
    seed: "classic rock hits",
    genre: "152",
    artists: [],
    accent: "#ff6b6b",
  },
  {
    id: "electronica",
    title: "Electrónica",
    description: "Dance, house y noches largas.",
    seed: "electronic dance hits",
    genre: "106",
    artists: [],
    accent: "#5cc9ff",
  },
  {
    id: "soul",
    title: "Soul y R&B",
    description: "Voz, groove y terciopelo.",
    seed: "rnb soul hits",
    genre: "165",
    artists: [],
    accent: "#ffb3d9",
  },
  {
    id: "chill",
    title: "Chill",
    description: "Jazz, acústico y calma para trabajar.",
    seed: "chill acoustic jazz",
    genre: "129",
    artists: [],
    accent: "#ffe08a",
  },
  {
    id: "fiesta",
    title: "Fiesta",
    description: "Cumbia, salsa y cuarteto para el finde.",
    seed: "cumbia fiesta hits",
    genre: "71",
    artists: [],
    accent: "#ffd05c",
  },
  {
    id: "metal",
    title: "Metal",
    description: "Pesado de verdad, sin avisos.",
    seed: "metal hits",
    genre: "464",
    artists: [],
    accent: "#a8ff6b",
  },
];

export function stationById(id: string | null | undefined): RadioStation | null {
  if (!id) return null;
  return RADIO_STATIONS.find((station) => station.id === id) ?? null;
}

export async function loadStation(station: RadioStation): Promise<Track[]> {
  // A real seed track gives YouTube Music's radio something to expand.
  const found = await catalog.search(station.seed, "track").catch(() => null);
  const seed = found?.items.find((item) => item.type === "track");
  if (seed) {
    const radio = await catalog.radio(seed.id, 30).catch(() => null);
    const tracks = dedupeTracks(
      (radio?.items ?? [])
        .map(toClientTrack)
        .filter((track) => track.id && !isLowQualityTrack(track)),
    );
    if (tracks.length >= 4) return tracks;
  }
  // Deezer charts for the style keep the station alive when the radio fails.
  const result = await catalogDiscovery({
    genres: [station.genre],
    artists: station.artists,
    limit: 20,
  }).catch(() => ({ items: [], source: "charts" as const }));
  return dedupeTracks(
    result.items.map(toClientTrack).filter((track) => track.id && !isLowQualityTrack(track)),
  );
}

export function useRadioStation(id: string | null) {
  const station = stationById(id);
  return useQuery({
    queryKey: ["radio", "station", id],
    enabled: Boolean(station),
    staleTime: 10 * 60_000,
    queryFn: () => loadStation(station as RadioStation),
  });
}
