import type { SearchResult, SearchType } from "@/lib/music/contracts";
import { postInnertube } from "./innertubeClient";
import { mapSearchResponse } from "./innertubeSearchMapper";
import { isJunkVideo, matchesQueryWell, normalizeSearchText } from "./innertubeSearchRanking";

export type InnertubeSearchFilter = SearchType | "video";

type TrackResult = Extract<SearchResult, { type: "track" }>;

const SEARCH_PARAMS: Partial<Record<InnertubeSearchFilter, string>> = {
  track: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  video: "EgWKAQIQAWoKEAkQBRAKEAMQBA%3D%3D",
  artist: "EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D",
  album: "EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D",
  playlist: "EgWKAQIoAWoKEAkQBRAKEAMQBA%3D%3D",
};

export async function searchRaw(
  query: string,
  filter?: InnertubeSearchFilter,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const params = filter ? SEARCH_PARAMS[filter] : undefined;
  const body = await postInnertube("search", { query, ...(params ? { params } : {}) }, { signal });
  return mapSearchResponse(body);
}

function onlyTracks(results: SearchResult[]): TrackResult[] {
  return results.filter((item): item is TrackResult => item.type === "track");
}

function settledOrEmpty(result: PromiseSettledResult<SearchResult[]>): SearchResult[] {
  return result.status === "fulfilled" ? result.value : [];
}

function throwIfAllFailed(results: PromiseSettledResult<SearchResult[]>[]): void {
  const firstFailure = results.find((result) => result.status === "rejected");
  if (firstFailure && results.every((result) => result.status === "rejected")) {
    throw firstFailure.reason;
  }
}

function matches(query: string, track: TrackResult): boolean {
  return matchesQueryWell(
    query,
    track.title,
    track.artists.map((artist) => artist.name),
  );
}

function createCollector(enrichment: Map<string, TrackResult>, query: string) {
  const results: SearchResult[] = [];
  const seen = new Set<string>();
  const add = (item: SearchResult) => {
    const key = `${item.type}:${item.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (item.type !== "track") {
      results.push(item);
      return;
    }
    const detailed = enrichment.get(item.id);
    const track =
      detailed && detailed.durationMs > 0 && !item.durationMs ? { ...item, ...detailed } : item;
    // Mixed and typed results also carry covers, tribute bands, karaoke and
    // hardtekk edits: those are other recordings and do not belong in a
    // search for the song unless the query asks for them.
    const label = `${track.title} ${track.artists.map((artist) => artist.name).join(" ")}`;
    if (isJunkVideo(label, query)) return;
    results.push(track);
  };
  return { results, add };
}

function artistKeys(names: string[]): Set<string> {
  return new Set(names.map((name) => normalizeSearchText(name)).filter((name) => name.length > 0));
}

// The first track of the mixed search is usually the recording the listener
// means (the album song by its real artist). Tracks by that same artist that
// match the query come before covers or versions by other artists, while the
// order YouTube Music gave is kept inside each group.
function prioritizeTopArtist(
  tracks: TrackResult[],
  topResult: SearchResult | undefined,
): TrackResult[] {
  if (!topResult || topResult.type !== "track") return tracks;
  const artists = artistKeys(topResult.artists.map((artist) => artist.name));
  if (artists.size === 0) return tracks;
  const isTopArtist = (track: TrackResult) =>
    track.artists.some((artist) => artists.has(normalizeSearchText(artist.name)));
  return [...tracks].sort((a, b) => Number(isTopArtist(b)) - Number(isTopArtist(a)));
}

async function searchTracksAndMixed(
  query: string,
  includeMixed: boolean,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const settled = await Promise.allSettled([
    searchRaw(query, undefined, signal),
    searchRaw(query, "track", signal),
    searchRaw(query, "video", signal),
  ]);
  throwIfAllFailed(settled);
  const [mixed, tracks, videos] = [
    settledOrEmpty(settled[0]),
    onlyTracks(settledOrEmpty(settled[1])),
    onlyTracks(settledOrEmpty(settled[2])),
  ];
  const enrichment = new Map([...tracks, ...videos].map((track) => [track.id, track] as const));
  const qualifiedVideos = videos.filter(
    (video) => !isJunkVideo(video.title, query) && matches(query, video),
  );
  const { results, add } = createCollector(enrichment, query);
  const topResult = mixed[0];

  if (includeMixed && topResult && topResult.type !== "track") add(topResult);
  prioritizeTopArtist(
    tracks.filter((track) => matches(query, track)),
    topResult,
  ).forEach(add);
  if (includeMixed) {
    mixed.forEach(add);
  } else if (
    topResult?.type === "track" &&
    matches(query, topResult) &&
    !isJunkVideo(topResult.title, query)
  ) {
    add(topResult);
  }
  qualifiedVideos.forEach(add);
  tracks.filter((track) => !matches(query, track)).forEach(add);
  return results;
}

async function searchTyped(
  query: string,
  type: Exclude<SearchType, "all" | "track">,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const settled = await Promise.allSettled([
    searchRaw(query, undefined, signal),
    searchRaw(query, type, signal),
  ]);
  throwIfAllFailed(settled);
  const mixed = settledOrEmpty(settled[0]);
  const typed = settledOrEmpty(settled[1]).filter((item) => item.type === type);
  const { results, add } = createCollector(new Map(), query);
  if (mixed[0]?.type === type) add(mixed[0]);
  typed.forEach(add);
  return results;
}

export function searchCatalog(
  query: string,
  type: SearchType = "all",
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  if (type === "all") return searchTracksAndMixed(query, true, signal);
  if (type === "track") return searchTracksAndMixed(query, false, signal);
  return searchTyped(query, type, signal);
}
