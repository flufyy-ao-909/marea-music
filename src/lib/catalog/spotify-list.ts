// Reads a public Spotify playlist, album or song without API keys. Spotify's
// embed page ships the track list in its `__NEXT_DATA__` JSON, which is enough
// to import the song names into Marea.
import { parseMusicLink } from "./links";

export interface ImportedListTrack {
  title: string;
  artist: string;
}

export interface ImportedList {
  title: string;
  tracks: ImportedListTrack[];
}

const TIMEOUT_MS = 9_000;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_LIMIT = 50;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const cache = new Map<string, { at: number; value: ImportedList }>();

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x27;/gi, "'")
    .replace(/&amp;/g, "&");
}

function pageTitle(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return decodeEntities(match?.[1] ?? "")
    .replace(/\s*[|·]\s*Spotify\s*$/i, "")
    .replace(/^Spotify\s*[–-]\s*/i, "")
    .trim();
}

function nextData(html: string): unknown {
  const match = /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]) as unknown;
  } catch {
    return null;
  }
}

/** Walks the embed JSON collecting every entry that points at a Spotify track. */
function collectTracks(node: unknown): ImportedListTrack[] {
  const out: ImportedListTrack[] = [];
  const seen = new Set<string>();

  const walk = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 14) return;
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry, depth + 1);
      return;
    }
    const obj = value as Record<string, unknown>;
    const uri = typeof obj["uri"] === "string" ? obj["uri"] : "";
    const title = typeof obj["title"] === "string" ? obj["title"].trim() : "";
    const subtitle = typeof obj["subtitle"] === "string" ? obj["subtitle"].trim() : "";
    if (uri.startsWith("spotify:track:") && title) {
      const key = `${title.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ title, artist: subtitle });
      }
    }
    for (const child of Object.values(obj)) walk(child, depth + 1);
  };

  walk(node, 0);
  return out;
}

function listName(node: unknown): string {
  let found = "";
  const walk = (value: unknown, depth: number) => {
    if (found || !value || typeof value !== "object" || depth > 8) return;
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry, depth + 1);
      return;
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj["trackList"] === "object" && obj["trackList"]) {
      const name = obj["name"] ?? obj["title"];
      if (typeof name === "string" && name.trim()) found = name.trim();
    }
    for (const child of Object.values(obj)) walk(child, depth + 1);
  };
  walk(node, 0);
  return found;
}

/**
 * Resolves a Spotify list link (playlist, album or song) into song names.
 * Throws a readable Error when Spotify does not expose the list.
 */
export async function resolveSpotifyList(url: string): Promise<ImportedList> {
  const link = parseMusicLink(url);
  if (!link || link.provider !== "spotify") {
    throw new Error("Pega un enlace de Spotify (playlist, álbum o canción).");
  }
  if (!["playlist", "album", "track"].includes(link.kind)) {
    throw new Error("Ese enlace de Spotify no es una lista de canciones.");
  }

  const key = `${link.kind}:${link.id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let html: string;
  try {
    const response = await fetch(`https://open.spotify.com/embed/${link.kind}/${link.id}`, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html",
        "accept-language": "es-ES,es;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error("status");
    html = await response.text();
  } catch {
    throw new Error("Spotify no respondió. Comprueba el enlace e inténtalo otra vez.");
  }

  const data = nextData(html);
  let tracks = data ? collectTracks(data) : [];
  if (!tracks.length) {
    // Some embeds only expose the metadata in the page title.
    const title = pageTitle(html);
    const parts = title.split(/\s+[–-]\s+/);
    if (link.kind === "track" && parts[0]) {
      tracks = [{ title: parts[0].trim(), artist: parts[1]?.split("·")[0]?.trim() ?? "" }];
    }
  }
  if (!tracks.length) {
    throw new Error(
      "Spotify no muestra las canciones de esa lista. Prueba con otra playlist pública o pega la lista a mano.",
    );
  }

  const value: ImportedList = {
    title: (data ? listName(data) : "") || pageTitle(html) || "Favoritos de Spotify",
    tracks: tracks.slice(0, 100),
  };

  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}
