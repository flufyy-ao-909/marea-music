// Licensed catalog sources that Marea can stream legally:
// - Audius: independent artists, streamed through its public API.
// - Jamendo: Creative Commons catalog, streamed through the v3 API (needs a
//   free non-commercial client id in JAMENDO_CLIENT_ID).
// Both return the same track shape the player already uses and keep their
// audio URL remote: nothing is copied or cached, and the native <audio>
// element plays them in the background. Attribution links come with each
// track (sourceUrl / licenseUrl).
import type { SearchResult, TrackDetails, TrackProvider } from "@/lib/music/contracts";

export type LicensedSearchTrack = Extract<SearchResult, { type: "track" }>;

const AUDIUS_BASE = "https://api.audius.co/v1";
const JAMENDO_BASE = "https://api.jamendo.com/v3.0";
const SEARCH_TIMEOUT_MS = 8_000;

function audiusAppName(): string {
  const fromEnv = typeof process !== "undefined" ? process.env["AUDIUS_APP_NAME"] : undefined;
  return (fromEnv ?? "").trim() || "Marea";
}

function jamendoClientId(): string {
  const fromEnv = typeof process !== "undefined" ? process.env["JAMENDO_CLIENT_ID"] : undefined;
  return (fromEnv ?? "").trim();
}

export function isLicensedTrackId(id: string): boolean {
  return id.startsWith("audius:") || id.startsWith("jamendo:");
}

function providerOf(id: string): TrackProvider {
  return id.startsWith("audius:") ? "audius" : "jamendo";
}

// ---- Audius ---------------------------------------------------------------

interface AudiusUser {
  id?: string;
  name?: string;
  handle?: string;
}

interface AudiusRawTrack {
  id?: string;
  title?: string;
  duration?: number;
  permalink?: string;
  is_streamable?: boolean;
  is_stream_gated?: boolean;
  is_delete?: boolean;
  is_unlisted?: boolean;
  is_available?: boolean;
  artwork?: Record<string, unknown>;
  user?: AudiusUser;
  artists?: { name?: string }[];
}

function audiusArtwork(raw: AudiusRawTrack): string | undefined {
  const art = raw.artwork;
  if (!art) return undefined;
  for (const size of ["1000x1000", "480x480", "150x150"]) {
    const value = art[size];
    if (typeof value === "string" && value) return value;
  }
  return undefined;
}

function mapAudiusTrack(raw: AudiusRawTrack): LicensedSearchTrack | null {
  if (!raw.id || !raw.title) return null;
  if (
    raw.is_delete ||
    raw.is_unlisted ||
    raw.is_stream_gated ||
    raw.is_streamable === false ||
    raw.is_available === false
  ) {
    return null;
  }
  const artistName = raw.user?.name || raw.artists?.[0]?.name || raw.user?.handle || "Audius";
  const artwork = audiusArtwork(raw);
  const id = `audius:${raw.id}`;
  const streamUrl = `${AUDIUS_BASE}/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${encodeURIComponent(audiusAppName())}`;
  const sourceUrl = raw.permalink ? `https://audius.co${raw.permalink}` : undefined;
  return {
    type: "track",
    id,
    title: raw.title,
    artists: [{ id: "unknown", name: artistName }],
    durationMs: Math.round((Number(raw.duration) || 0) * 1000),
    ...(artwork ? { cover: { url: artwork, width: 1000, height: 1000 } } : {}),
    audioUrl: streamUrl,
    provider: providerOf(id),
    backgroundPlayable: true,
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

async function audiusFetch(path: string, signal?: AbortSignal): Promise<unknown> {
  const url = new URL(`${AUDIUS_BASE}${path}`);
  url.searchParams.set("app_name", audiusAppName());
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: signal ?? AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Audius ${response.status}`);
  return response.json();
}

async function audiusSearch(query: string, limit: number): Promise<LicensedSearchTrack[]> {
  const url = new URL(`${AUDIUS_BASE}/tracks/search`);
  url.searchParams.set("query", query);
  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 20)));
  url.searchParams.set("app_name", audiusAppName());
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Audius ${response.status}`);
  const body = (await response.json()) as { data?: AudiusRawTrack[] };
  return (body.data ?? [])
    .map(mapAudiusTrack)
    .filter((track): track is LicensedSearchTrack => track !== null)
    .slice(0, limit);
}

async function audiusTrack(id: string): Promise<LicensedSearchTrack | null> {
  const body = (await audiusFetch(`/tracks/${encodeURIComponent(id)}`)) as {
    data?: AudiusRawTrack | AudiusRawTrack[];
  };
  const raw = Array.isArray(body.data) ? body.data[0] : body.data;
  return raw ? mapAudiusTrack(raw) : null;
}

async function audiusRelated(id: string, limit: number): Promise<LicensedSearchTrack[]> {
  const url = new URL(`${AUDIUS_BASE}/tracks/${encodeURIComponent(id)}/related`);
  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 50)));
  url.searchParams.set("app_name", audiusAppName());
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { data?: AudiusRawTrack[] };
  return (body.data ?? [])
    .map(mapAudiusTrack)
    .filter((track): track is LicensedSearchTrack => track !== null)
    .slice(0, limit);
}

// ---- Jamendo --------------------------------------------------------------

interface JamendoRawTrack {
  id?: string | number;
  name?: string;
  artist_name?: string;
  duration?: number;
  image?: string;
  audio?: string;
  shareurl?: string;
  license_ccurl?: string;
}

function mapJamendoTrack(raw: JamendoRawTrack): LicensedSearchTrack | null {
  if (raw.id === undefined || raw.id === null || !raw.name) return null;
  const audio = typeof raw.audio === "string" ? raw.audio : "";
  if (!audio) return null;
  const id = `jamendo:${raw.id}`;
  return {
    type: "track",
    id,
    title: raw.name,
    artists: [{ id: "unknown", name: raw.artist_name || "Jamendo" }],
    durationMs: Math.round((Number(raw.duration) || 0) * 1000),
    ...(raw.image ? { cover: { url: raw.image, width: 600, height: 600 } } : {}),
    audioUrl: audio,
    provider: providerOf(id),
    backgroundPlayable: true,
    ...(raw.shareurl ? { sourceUrl: raw.shareurl } : {}),
    ...(raw.license_ccurl ? { licenseUrl: raw.license_ccurl } : {}),
  };
}

interface JamendoResponse {
  headers?: { status?: string; error_message?: string };
  results?: JamendoRawTrack[];
}

async function jamendoTracks(
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<JamendoRawTrack[]> {
  const clientId = jamendoClientId();
  if (!clientId) return [];
  const url = new URL(`${JAMENDO_BASE}/tracks/`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("format", "json");
  url.searchParams.set("audioformat", "mp32");
  url.searchParams.set("include", "licenses");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: signal ?? AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Jamendo ${response.status}`);
  const body = (await response.json()) as JamendoResponse;
  if (body.headers?.status && body.headers.status !== "success") {
    console.error("[marea] jamendo", body.headers.error_message ?? body.headers.status);
    return [];
  }
  return body.results ?? [];
}

async function jamendoSearch(query: string, limit: number): Promise<LicensedSearchTrack[]> {
  const raw = await jamendoTracks({
    search: query,
    limit: String(Math.min(Math.max(limit, 1), 20)),
  });
  return raw
    .map(mapJamendoTrack)
    .filter((track): track is LicensedSearchTrack => track !== null)
    .slice(0, limit);
}

async function jamendoTrack(id: string): Promise<LicensedSearchTrack | null> {
  const raw = await jamendoTracks({ id, limit: "1" });
  return raw[0] ? mapJamendoTrack(raw[0]) : null;
}

// ---- Public API -----------------------------------------------------------

// Round-robin merge so both catalogs are visible near the top of the results.
export async function searchLicensedTracks(
  query: string,
  limit = 6,
): Promise<LicensedSearchTrack[]> {
  const perSource = Math.max(2, Math.ceil(limit / 2));
  const [audius, jamendo] = await Promise.allSettled([
    audiusSearch(query, perSource),
    jamendoSearch(query, perSource),
  ]);
  const a = audius.status === "fulfilled" ? audius.value : [];
  const j = jamendo.status === "fulfilled" ? jamendo.value : [];
  if (audius.status === "rejected") {
    console.error(
      "[marea] audius search",
      audius.reason instanceof Error ? audius.reason.message : audius.reason,
    );
  }
  if (jamendo.status === "rejected") {
    console.error(
      "[marea] jamendo search",
      jamendo.reason instanceof Error ? jamendo.reason.message : jamendo.reason,
    );
  }
  const out: LicensedSearchTrack[] = [];
  for (let index = 0; index < Math.max(a.length, j.length); index += 1) {
    const left = a[index];
    if (left) out.push(left);
    const right = j[index];
    if (right) out.push(right);
  }
  return out.slice(0, limit);
}

export async function getLicensedTrack(id: string): Promise<TrackDetails | null> {
  const separator = id.indexOf(":");
  if (separator < 0) return null;
  const source = id.slice(0, separator);
  const rawId = id.slice(separator + 1);
  if (!rawId) return null;
  const track =
    source === "audius"
      ? await audiusTrack(rawId)
      : source === "jamendo"
        ? await jamendoTrack(rawId)
        : null;
  return track;
}

export async function licensedRadio(id: string, limit = 25): Promise<LicensedSearchTrack[]> {
  const separator = id.indexOf(":");
  if (separator < 0) return [];
  const source = id.slice(0, separator);
  const rawId = id.slice(separator + 1);
  if (!rawId) return [];
  if (source === "audius") return audiusRelated(rawId, limit);
  if (source === "jamendo") {
    // Jamendo has no related endpoint: continue with the same artist.
    try {
      const seed = await jamendoTrack(rawId);
      const artist = seed?.artists[0]?.name;
      if (!artist || artist === "Jamendo") return [];
      const raw = await jamendoTracks({ search: artist, limit: String(limit) });
      return raw
        .map(mapJamendoTrack)
        .filter((track): track is LicensedSearchTrack => track !== null && track.id !== id)
        .slice(0, limit);
    } catch {
      return [];
    }
  }
  return [];
}
