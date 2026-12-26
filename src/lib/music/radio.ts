// Radio stations built from the public catalog. Every station starts from a
// hand-picked list of well-known songs, so the first tanda is recognisable and
// YouTube Music's own radio keeps expanding it with similar artists. When that
// radio is unavailable the discovery service fills the gap.
import { useQuery } from "@tanstack/react-query";
import { catalog, discovery as catalogDiscovery } from "@/lib/catalog/catalog";
import { dedupeTracks, isLowQualityTrack } from "@/lib/music/quality";
import { toClientTrack, type Track } from "@/lib/music/model";

export type RadioMood = "animar" | "concentrar" | "descubrir";

export interface RadioStation {
  id: string;
  title: string;
  description: string;
  /** Famous songs used as seeds, rotated by tanda. */
  hits: readonly string[];
  /** Deezer genre id used when the radio cannot be resolved. */
  genre: string;
  /** Well-known artists of the style, used by the discovery fallback. */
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
    description: "Los hits que suenan en todas partes.",
    hits: [
      "Dua Lipa Levitating",
      "The Weeknd Blinding Lights",
      "Harry Styles As It Was",
      "Taylor Swift Anti-Hero",
      "Olivia Rodrigo drivers license",
      "Billie Eilish bad guy",
    ],
    genre: "132",
    artists: ["Dua Lipa", "The Weeknd", "Harry Styles"],
    accent: "#d7ff5c",
    mood: "animar",
  },
  {
    id: "latino",
    title: "Reggaetón",
    description: "Perreo de ahora y de siempre.",
    hits: [
      "Bad Bunny Titi Me Pregunto",
      "Karol G Provenza",
      "Feid Normal",
      "Rauw Alejandro Todo de Ti",
      "Maluma Hawaí",
      "Rosalía Despechá",
    ],
    genre: "122",
    artists: ["Bad Bunny", "Karol G", "Feid"],
    accent: "#ff8a5c",
    mood: "animar",
  },
  {
    id: "perreo",
    title: "Perreo clásico",
    description: "Los que nunca fallan en una fiesta.",
    hits: [
      "Daddy Yankee Gasolina",
      "Don Omar Danza Kuduro",
      "Wisin y Yandel Rakata",
      "Ivy Queen Yo Quiero Bailar",
      "Tego Calderón Pa Que Retozen",
      "Arcángel Pa Que la Pases Bien",
    ],
    genre: "122",
    artists: ["Daddy Yankee", "Don Omar", "Wisin & Yandel"],
    accent: "#ff6f91",
    mood: "animar",
  },
  {
    id: "urbano",
    title: "Hip-hop",
    description: "Rap, trap y versos que se saben todos.",
    hits: [
      "Kendrick Lamar HUMBLE",
      "Drake God's Plan",
      "Travis Scott SICKO MODE",
      "Eminem Lose Yourself",
      "Kanye West Stronger",
      "J Balvin Mi Gente",
    ],
    genre: "116",
    artists: ["Kendrick Lamar", "Drake", "Travis Scott"],
    accent: "#b6a8ff",
    mood: "animar",
  },
  {
    id: "rock",
    title: "Rock",
    description: "Riffs que reconoce hasta tu vecino.",
    hits: [
      "Queen Bohemian Rhapsody",
      "Nirvana Smells Like Teen Spirit",
      "AC/DC Back In Black",
      "Arctic Monkeys Do I Wanna Know",
      "Foo Fighters Everlong",
      "Led Zeppelin Immigrant Song",
    ],
    genre: "152",
    artists: ["Queen", "Nirvana", "Arctic Monkeys"],
    accent: "#ff6b6b",
    mood: "animar",
  },
  {
    id: "rock-es",
    title: "Rock en español",
    description: "Himnos que se cantan a gritos.",
    hits: [
      "Soda Stereo De Música Ligera",
      "Héroes del Silencio Entre dos tierras",
      "Maná Oye Mi Amor",
      "Los Prisioneros Tren al sur",
      "Café Tacvba Eres",
      "Enanitos Verdes Lamento Boliviano",
    ],
    genre: "152",
    artists: ["Soda Stereo", "Maná", "Héroes del Silencio"],
    accent: "#ff9f43",
    mood: "animar",
  },
  {
    id: "indie",
    title: "Indie",
    description: "Guitarras, sintes y voces raras.",
    hits: [
      "Tame Impala The Less I Know the Better",
      "Arctic Monkeys 505",
      "The 1975 Somebody Else",
      "Mitski My Love Mine All Mine",
      "Vampire Weekend A-Punk",
      "Phoebe Bridgers Motion Sickness",
    ],
    genre: "85",
    artists: ["Tame Impala", "The 1975", "Mitski"],
    accent: "#7fe0c8",
    mood: "descubrir",
  },
  {
    id: "electronica",
    title: "Electrónica",
    description: "Dance, house y noches largas.",
    hits: [
      "Daft Punk One More Time",
      "Avicii Wake Me Up",
      "Calvin Harris Summer",
      "David Guetta Titanium",
      "Swedish House Mafia Don't You Worry Child",
      "Martin Garrix Animals",
    ],
    genre: "106",
    artists: ["Daft Punk", "Avicii", "Calvin Harris"],
    accent: "#5cc9ff",
    mood: "animar",
  },
  {
    id: "disco",
    title: "Funk y disco",
    description: "Groove para mover los pies.",
    hits: [
      "Earth Wind and Fire September",
      "Bee Gees Stayin Alive",
      "Chic Le Freak",
      "Bruno Mars 24K Magic",
      "Michael Jackson Don't Stop Til You Get Enough",
      "Prince Kiss",
    ],
    genre: "113",
    artists: ["Earth, Wind & Fire", "Chic", "Bruno Mars"],
    accent: "#ffe27a",
    mood: "animar",
  },
  {
    id: "soul",
    title: "Soul y R&B",
    description: "Voz, groove y terciopelo.",
    hits: [
      "Frank Ocean Pink + White",
      "SZA Kill Bill",
      "The Weeknd Save Your Tears",
      "Daniel Caesar Best Part",
      "Alicia Keys If I Ain't Got You",
      "H.E.R. Focus",
    ],
    genre: "165",
    artists: ["Frank Ocean", "SZA", "Daniel Caesar"],
    accent: "#ffb3d9",
    mood: "concentrar",
  },
  {
    id: "chill",
    title: "Chill",
    description: "Calma para trabajar o no hacer nada.",
    hits: [
      "Norah Jones Don't Know Why",
      "Khruangbin Time (You and I)",
      "Men I Trust Show Me How",
      "Cigarettes After Sex Apocalypse",
      "Mac DeMarco Chamber of Reflection",
      "Bonobo Kerala",
    ],
    genre: "129",
    artists: ["Khruangbin", "Men I Trust", "Cigarettes After Sex"],
    accent: "#ffe08a",
    mood: "concentrar",
  },
  {
    id: "jazz",
    title: "Jazz",
    description: "Clásicos de club, copa y penumbra.",
    hits: [
      "Nina Simone Feeling Good",
      "Dave Brubeck Take Five",
      "Frank Sinatra Fly Me to the Moon",
      "Etta James At Last",
      "Louis Armstrong What a Wonderful World",
      "Chet Baker My Funny Valentine",
    ],
    genre: "129",
    artists: ["Nina Simone", "Etta James", "Chet Baker"],
    accent: "#e0b98a",
    mood: "concentrar",
  },
  {
    id: "acustico",
    title: "Acústico",
    description: "Guitarra, voz y nada más.",
    hits: [
      "Ed Sheeran Perfect",
      "John Mayer Slow Dancing in a Burning Room",
      "Tracy Chapman Fast Car",
      "Fleetwood Mac Landslide",
      "José González Heartbeats",
      "Bon Iver Holocene",
    ],
    genre: "129",
    artists: ["Ed Sheeran", "John Mayer", "Tracy Chapman"],
    accent: "#e6c7a0",
    mood: "concentrar",
  },
  {
    id: "fiesta",
    title: "Cumbia y salsa",
    description: "Para bailar hasta que cierren.",
    hits: [
      "Los Ángeles Azules Nunca Es Suficiente",
      "Marc Anthony Vivir Mi Vida",
      "Celia Cruz La Vida Es Un Carnaval",
      "Grupo Niche Cali Pachanguero",
      "Selena Bidi Bidi Bom Bom",
      "La Sonora Dinamita Escándalo",
    ],
    genre: "71",
    artists: ["Los Ángeles Azules", "Marc Anthony", "Celia Cruz"],
    accent: "#ffd05c",
    mood: "animar",
  },
  {
    id: "mexicana",
    title: "Regional mexicano",
    description: "Corridos, banda y desamor.",
    hits: [
      "Peso Pluma Ella Baila Sola",
      "Grupo Frontera un x100to",
      "Natanael Cano AMG",
      "Christian Nodal Adiós Amor",
      "Carin León La Boda del Huitlacoche",
      "Julión Álvarez Te Hubieras Ido Antes",
    ],
    genre: "71",
    artists: ["Peso Pluma", "Grupo Frontera", "Christian Nodal"],
    accent: "#f6b26b",
    mood: "animar",
  },
  {
    id: "kpop",
    title: "K-pop",
    description: "Coreografías imposibles y estribillos enormes.",
    hits: [
      "BTS Dynamite",
      "BLACKPINK How You Like That",
      "NewJeans Super Shy",
      "TWICE Fancy",
      "Stray Kids God's Menu",
      "IVE LOVE DIVE",
    ],
    genre: "132",
    artists: ["BTS", "BLACKPINK", "NewJeans"],
    accent: "#ffb3f0",
    mood: "animar",
  },
  {
    id: "afrobeat",
    title: "Afrobeat",
    description: "Ritmo de Lagos a tu salón.",
    hits: [
      "Burna Boy Last Last",
      "Wizkid Essence",
      "Rema Calm Down",
      "Tems Free Mind",
      "Davido Fall",
      "CKay love nwantiti",
    ],
    genre: "165",
    artists: ["Burna Boy", "Wizkid", "Rema"],
    accent: "#ffcf6b",
    mood: "animar",
  },
  {
    id: "reggae",
    title: "Reggae",
    description: "Bajo redondo y sol permanente.",
    hits: [
      "Bob Marley Three Little Birds",
      "UB40 Red Red Wine",
      "Sean Paul Temperature",
      "Damian Marley Welcome to Jamrock",
      "Shaggy It Wasn't Me",
      "Inner Circle Sweat",
    ],
    genre: "144",
    artists: ["Bob Marley", "Sean Paul", "Shaggy"],
    accent: "#a8e05f",
    mood: "descubrir",
  },
  {
    id: "poppunk",
    title: "Pop punk",
    description: "Guitarras rápidas y dramas de instituto.",
    hits: [
      "blink-182 All the Small Things",
      "Green Day American Idiot",
      "Paramore Misery Business",
      "Fall Out Boy Sugar We're Goin Down",
      "Sum 41 Fat Lip",
      "My Chemical Romance I'm Not Okay",
    ],
    genre: "152",
    artists: ["blink-182", "Green Day", "Paramore"],
    accent: "#ff8fb1",
    mood: "animar",
  },
  {
    id: "metal",
    title: "Metal",
    description: "Pesado de verdad, sin avisos.",
    hits: [
      "Metallica Enter Sandman",
      "Iron Maiden The Trooper",
      "Slipknot Psychosocial",
      "System of a Down Chop Suey",
      "Pantera Walk",
      "Black Sabbath Paranoid",
    ],
    genre: "464",
    artists: ["Metallica", "Iron Maiden", "Slipknot"],
    accent: "#a8ff6b",
    mood: "animar",
  },
  {
    id: "clasicos",
    title: "Clásicos 80 y 90",
    description: "Los que todo el mundo se sabe.",
    hits: [
      "Michael Jackson Billie Jean",
      "a-ha Take On Me",
      "Toto Africa",
      "Tears for Fears Everybody Wants to Rule the World",
      "Madonna Like a Prayer",
      "Prince Purple Rain",
    ],
    genre: "132",
    artists: ["Michael Jackson", "a-ha", "Toto"],
    accent: "#c9a7ff",
    mood: "descubrir",
  },
  {
    id: "country",
    title: "Country",
    description: "Botas, guitarras y whiskey.",
    hits: [
      "Chris Stapleton Tennessee Whiskey",
      "Johnny Cash Hurt",
      "Dolly Parton Jolene",
      "Morgan Wallen Last Night",
      "Zach Bryan Something in the Orange",
      "Shania Twain Man I Feel Like a Woman",
    ],
    genre: "152",
    artists: ["Chris Stapleton", "Johnny Cash", "Dolly Parton"],
    accent: "#d9b38c",
    mood: "descubrir",
  },
];

/** Id of the station built from the person's own favourite songs. */
export const PERSONAL_STATION_ID = "para-ti";

/** Songs per tanda. */
const TANDA = 45;

export function stationById(id: string | null | undefined): RadioStation | null {
  if (!id) return null;
  return RADIO_STATIONS.find((station) => station.id === id) ?? null;
}

function prepare(tracks: Track[], blocked: ReadonlySet<string>): Track[] {
  return dedupeTracks(
    tracks.filter((track) => track.id && !isLowQualityTrack(track) && !blocked.has(track.id)),
  );
}

// Real catalog songs (an 11-character YouTube id) over licensed covers and
// remixes, which otherwise win the top spot of a search for a famous hit.
function isYoutubeTrackId(id: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(id);
}

function seedFrom(result: Awaited<ReturnType<typeof catalog.search>> | null): string | null {
  const tracks = (result?.items ?? []).filter((item) => item.type === "track");
  const official = tracks.find((item) => isYoutubeTrackId(item.id));
  return (official ?? tracks[0])?.id ?? null;
}

function knownSeedsFrom(
  result: Awaited<ReturnType<typeof catalog.search>> | null,
): ReturnType<typeof toClientTrack>[] {
  const tracks = (result?.items ?? []).filter((item) => item.type === "track");
  const official = tracks.filter((item) => isYoutubeTrackId(item.id));
  return (official.length ? official : tracks).slice(0, 2).map(toClientTrack);
}

/** Three known songs of the station, rotated so each tanda starts different. */
function hitsFor(station: RadioStation, variety: number): string[] {
  const total = station.hits.length;
  if (!total) return [];
  const start = (variety * 4) % total;
  return Array.from({ length: Math.min(4, total) }, (_, offset) => {
    return station.hits[(start + offset) % total] as string;
  });
}

/**
 * Resolves famous songs into real catalog tracks, then grows each one into its
 * own radio. Results are merged and deduped, so a tanda holds roughly 40-45
 * recognisable songs.
 */
export async function loadStation(
  station: RadioStation,
  variety = 0,
  blocked: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  const queries = hitsFor(station, variety);
  const searches = await Promise.all(
    queries.map((query) => catalog.search(query, "track").catch(() => null)),
  );

  const seedIds = searches.map(seedFrom).filter((id): id is string => Boolean(id));

  const radios = await Promise.all(seedIds.map((id) => catalog.radio(id, 20).catch(() => null)));

  const knownSeeds = searches.flatMap(knownSeedsFrom);
  const fromRadio = radios.flatMap((radio) => (radio?.items ?? []).map(toClientTrack));

  const tracks = prepare([...knownSeeds, ...fromRadio], blocked);
  if (tracks.length >= 12) return tracks.slice(0, TANDA);

  // Discovery with well-known artists of the style keeps the station alive.
  const result = await catalogDiscovery({
    genres: [station.genre],
    artists: [...station.artists],
    seeds: [...station.hits],
    limit: 50,
  }).catch(() => ({ items: [], source: "charts" as const }));

  return prepare([...tracks, ...result.items.map(toClientTrack)], blocked).slice(0, TANDA);
}

/** Extra songs for the active station, skipping everything already listed. */
export async function loadMoreTracks(
  station: RadioStation,
  current: readonly Track[],
  blocked: ReadonlySet<string> = new Set(),
  variety = 0,
): Promise<Track[]> {
  const seen = new Set(current.map((track) => track.id));
  const collected: Track[] = [];

  // Start from the last songs that are playing, then rotate the known hits.
  const last = current[current.length - 1];
  if (last) {
    const radio = await catalog.radio(last.id, 20).catch(() => null);
    collected.push(...(radio?.items ?? []).map(toClientTrack));
  }

  const nextHits = hitsFor(station, variety + 1);
  const searches = await Promise.all(
    nextHits.map((query) => catalog.search(query, "track").catch(() => null)),
  );
  const seedIds = searches.map(seedFrom).filter((id): id is string => Boolean(id));
  const radios = await Promise.all(seedIds.map((id) => catalog.radio(id, 20).catch(() => null)));
  collected.push(...radios.flatMap((radio) => (radio?.items ?? []).map(toClientTrack)));

  if (collected.length < 10) {
    const result = await catalogDiscovery({
      genres: [station.genre],
      artists: [...station.artists],
      seeds: [...station.hits],
      limit: 50,
    }).catch(() => ({ items: [], source: "charts" as const }));
    collected.push(...result.items.map(toClientTrack));
  }

  return prepare(collected, blocked)
    .filter((track) => !seen.has(track.id))
    .slice(0, 35);
}

/** A person's own station: several radios grown from the songs they liked. */
export async function loadPersonalStation(
  seedIds: readonly string[],
  variety = 0,
  blocked: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  if (!seedIds.length) return [];
  const offset = (variety * 3) % seedIds.length;
  const ordered = [...seedIds.slice(offset), ...seedIds.slice(0, offset)].slice(0, 4);

  const collected: Track[] = [];
  for (const id of ordered) {
    const radio = await catalog.radio(id, 30).catch(() => null);
    collected.push(...(radio?.items ?? []).map(toClientTrack));
    if (collected.length >= 24) break;
  }

  const seedSet = new Set(seedIds);
  return prepare(
    collected.filter((track) => !seedSet.has(track.id)),
    blocked,
  ).slice(0, TANDA);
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
