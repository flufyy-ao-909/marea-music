// Radio stations built from the public catalog: each one starts from real seed
// songs so YouTube Music's own radio keeps the set flowing, and falls back to
// the discovery service when that radio is unavailable. Every station carries
// several seeds so "Otra tanda" really changes the songs.
import { useQuery } from "@tanstack/react-query";
import { catalog, discovery as catalogDiscovery } from "@/lib/catalog/catalog";
import { dedupeTracks, isLowQualityTrack } from "@/lib/music/quality";
import { toClientTrack, type Track } from "@/lib/music/model";

export type RadioMood = "animar" | "concentrar" | "descubrir";

export interface RadioStation {
  id: string;
  title: string;
  description: string;
  /** Queries tried in order; each tanda starts from the next one. */
  seeds: readonly string[];
  /** Deezer genre id used when the radio cannot be resolved. */
  genre: string;
  artists: readonly string[];
  accent: string;
  mood: RadioMood;
}

export const RADIO_MOODS: readonly { id: RadioMood | "todo"; label: string }[] = [
  { id: "todo", label: "Todas" },
  { id: "animar", label: "Para animar" },
  { id: "concentrar", label: "Para concentrarme" },
  { id: "descubrir", label: "Para descubrir" },
];

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    id: "pop",
    title: "Pop del momento",
    description: "Los estribillos que no se van de la cabeza.",
    seeds: ["pop hits", "pop 2025 hits", "top pop songs"],
    genre: "132",
    artists: [],
    accent: "#d7ff5c",
    mood: "animar",
  },
  {
    id: "latino",
    title: "Latino",
    description: "Reggaetón, pop latino y perreo suave.",
    seeds: ["reggaeton hits", "latin pop hits", "bachata hits"],
    genre: "122",
    artists: [],
    accent: "#ff8a5c",
    mood: "animar",
  },
  {
    id: "urbano",
    title: "Urbano",
    description: "Hip-hop y trap, de lo nuevo a lo clásico.",
    seeds: ["hip hop hits", "trap hits", "rap latino hits"],
    genre: "116",
    artists: [],
    accent: "#b6a8ff",
    mood: "animar",
  },
  {
    id: "indie",
    title: "Indie",
    description: "Guitarras, sintetizadores y voces raras.",
    seeds: ["indie alternative hits", "indie pop hits", "bedroom pop hits"],
    genre: "85",
    artists: [],
    accent: "#7fe0c8",
    mood: "descubrir",
  },
  {
    id: "rock",
    title: "Rock",
    description: "Riffs para subir el volumen.",
    seeds: ["classic rock hits", "garage rock", "alternrock"],
    genre: "152",
    artists: [],
    accent: "#ff6b6b",
    mood: "animar",
  },
  {
    id: "electronica",
    title: "Electrónica",
    description: "Dance, house y noches largas.",
    seeds: ["electronic dance hits", "house music", "techno hits"],
    genre: "106",
    artists: [],
    accent: "#5cc9ff",
    mood: "animar",
  },
  {
    id: "soul",
    title: "Soul y R&B",
    description: "Voz, groove y terciopelo.",
    seeds: ["rnb soul hits", "neo soul", "motown classics"],
    genre: "165",
    artists: [],
    accent: "#ffb3d9",
    mood: "concentrar",
  },
  {
    id: "chill",
    title: "Chill",
    description: "Jazz, acústico y calma para trabajar.",
    seeds: ["chill acoustic jazz", "lofi beats", "ambient focus"],
    genre: "129",
    artists: [],
    accent: "#ffe08a",
    mood: "concentrar",
  },
  {
    id: "fiesta",
    title: "Fiesta",
    description: "Cumbia, salsa y cuarteto para el finde.",
    seeds: ["cumbia fiesta hits", "salsa hits", "cuarteto hits"],
    genre: "71",
    artists: [],
    accent: "#ffd05c",
    mood: "animar",
  },
  {
    id: "metal",
    title: "Metal",
    description: "Pesado de verdad, sin avisos.",
    seeds: ["metal hits", "heavy metal classics", "metalcore"],
    genre: "464",
    artists: [],
    accent: "#a8ff6b",
    mood: "animar",
  },
  {
    id: "acustico",
    title: "Acústico",
    description: "Guitarra, voz y nada más.",
    seeds: ["acoustic covers", "acoustic folk", "singer songwriter"],
    genre: "129",
    artists: [],
    accent: "#e6c7a0",
    mood: "concentrar",
  },
  {
    id: "clasicos",
    title: "Clásicos",
    description: "Los 80 y 90 que todo el mundo reconoce.",
    seeds: ["80s hits", "90s hits", "classic pop hits"],
    genre: "132",
    artists: [],
    accent: "#c9a7ff",
    mood: "descubrir",
  },
];

/** Id of the station built from the person's own favourite songs. */
export const PERSONAL_STATION_ID = "para-ti";

export function stationById(id: string | null | undefined): RadioStation | null {
  if (!id) return null;
  return RADIO_STATIONS.find((station) => station.id === id) ?? null;
}

function prepare(tracks: Track[], blocked: ReadonlySet<string>): Track[] {
  return dedupeTracks(
    tracks.filter((track) => track.id && !isLowQualityTrack(track) && !blocked.has(track.id)),
  );
}

/** Loads one tanda of a station, rotated by `variety`. */
export async function loadStation(
  station: RadioStation,
  variety = 0,
  blocked: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  const seedQuery = station.seeds[variety % station.seeds.length] ?? station.seeds[0];
  const found = seedQuery ? await catalog.search(seedQuery, "track").catch(() => null) : null;
  const seedTracks = (found?.items ?? []).filter((item) => item.type === "track").slice(0, 2);

  const collected: Track[] = [];
  for (const seed of seedTracks) {
    const radio = await catalog.radio(seed.id, 30).catch(() => null);
    collected.push(...(radio?.items ?? []).map(toClientTrack));
    if (collected.length >= 16) break;
  }
  const tracks = prepare(collected, blocked);
  if (tracks.length >= 6) return tracks.slice(0, 40);

  // Deezer charts for the style keep the station alive when the radio fails.
  const result = await catalogDiscovery({
    genres: [station.genre],
    artists: [...station.artists],
    seeds: [...station.seeds],
    limit: 25,
  }).catch(() => ({ items: [], source: "charts" as const }));
  return prepare(result.items.map(toClientTrack), blocked).slice(0, 30);
}

/** Extra songs for the active station, skipping everything already listed. */
export async function loadMoreTracks(
  station: RadioStation,
  current: readonly Track[],
  blocked: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  const seen = new Set(current.map((track) => track.id));
  const last = current[current.length - 1];
  const collected: Track[] = [];

  if (last) {
    const radio = await catalog.radio(last.id, 25).catch(() => null);
    collected.push(...(radio?.items ?? []).map(toClientTrack));
  }
  if (collected.length < 6) {
    const result = await catalogDiscovery({
      genres: [station.genre],
      artists: [...station.artists],
      seeds: [...station.seeds],
      limit: 30,
    }).catch(() => ({ items: [], source: "charts" as const }));
    collected.push(...result.items.map(toClientTrack));
  }

  return prepare(collected, blocked)
    .filter((track) => !seen.has(track.id))
    .slice(0, 30);
}

/** A person's own station: several radios grown from the songs they liked. */
export async function loadPersonalStation(
  seedIds: readonly string[],
  variety = 0,
  blocked: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  if (!seedIds.length) return [];
  const offset = (variety * 3) % seedIds.length;
  const ordered = [...seedIds.slice(offset), ...seedIds.slice(0, offset)].slice(0, 3);

  const collected: Track[] = [];
  for (const id of ordered) {
    const radio = await catalog.radio(id, 25).catch(() => null);
    collected.push(...(radio?.items ?? []).map(toClientTrack));
    if (collected.length >= 16) break;
  }

  const seedSet = new Set(seedIds);
  return prepare(
    collected.filter((track) => !seedSet.has(track.id)),
    blocked,
  ).slice(0, 40);
}

export function useRadioStation(id: string | null, variety = 0, blocked: readonly string[] = []) {
  const station = stationById(id);
  return useQuery({
    queryKey: ["radio", "station", id, variety, blocked.join(",")],
    enabled: Boolean(station),
    staleTime: 10 * 60_000,
    queryFn: () => loadStation(station as RadioStation, variety, new Set(blocked)),
  });
}

export function usePersonalRadio(
  seedIds: readonly string[],
  variety = 0,
  blocked: readonly string[] = [],
) {
  const seeds = seedIds.slice(0, 12);
  return useQuery({
    queryKey: ["radio", "personal", seeds.join(","), variety, blocked.join(",")],
    enabled: seeds.length > 0,
    staleTime: 10 * 60_000,
    queryFn: () => loadPersonalStation(seeds, variety, new Set(blocked)),
  });
}

// ---- recently played --------------------------------------------------------

const RECENT_KEY = "marea:radio:recent";

export function recentStationIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (id): id is string =>
        typeof id === "string" && (id === PERSONAL_STATION_ID || Boolean(stationById(id))),
    );
  } catch {
    return [];
  }
}

export function rememberStation(id: string): void {
  if (typeof window === "undefined" || !id) return;
  try {
    const next = [id, ...recentStationIds().filter((entry) => entry !== id)].slice(0, 4);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // A full or blocked storage only costs the shortcut, never the station.
  }
}
