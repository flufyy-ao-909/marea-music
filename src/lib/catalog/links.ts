// Server-side resolver for music links from other services. Marea plays from the
// YouTube Music catalog, so a link from Spotify, SoundCloud, Apple Music, Deezer,
// YouTube or any other page is turned into a search query (or a direct video id)
// that the client resolves against the catalog.
//
// No API keys are involved: each service exposes badges/metadata publicly.

export type MusicLinkProvider =
  "spotify" | "soundcloud" | "apple-music" | "deezer" | "youtube" | "youtube-music" | "other";

export type MusicLinkKind = "track" | "album" | "playlist" | "artist" | "unknown";

export interface ParsedMusicLink {
  provider: MusicLinkProvider;
  kind: MusicLinkKind;
  id: string;
  url: string;
}

export interface ResolvedMusicLink {
  provider: MusicLinkProvider;
  kind: MusicLinkKind;
  /** Song title, or the page title for lists/albums. */
  title: string;
  artist?: string;
  coverUrl?: string;
  /** YouTube video id when the link already points at a playable video. */
  trackId?: string;
  /** What the client should search the catalog for. */
  query: string;
  /** Host name for links from services without a dedicated adapter. */
  host?: string;
}

export type MusicLinkErrorCode = "invalid" | "unsupported" | "unreachable";

export class MusicLinkError extends Error {
  constructor(public readonly code: MusicLinkErrorCode) {
    super(code);
    this.name = "MusicLinkError";
  }
}

const TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_LIMIT = 100;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const SPOTIFY_KINDS: readonly MusicLinkKind[] = ["track", "album", "playlist", "artist"];
const DEEZER_KINDS: readonly MusicLinkKind[] = ["track", "album", "playlist", "artist"];

const cache = new Map<string, { at: number; value: ResolvedMusicLink }>();

function normalizeHost(host: string): string {
  return host
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/^m\./, "");
}

function youtubeVideoId(url: URL, host: string): string | null {
  if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
  if (!host.endsWith("youtube.com")) return null;
  const fromQuery = url.searchParams.get("v");
  if (fromQuery) return fromQuery;
  const segments = url.pathname.split("/").filter(Boolean);
  if ((segments[0] === "shorts" || segments[0] === "embed") && segments[1]) return segments[1];
  return null;
}

export function parseMusicLink(input: string): ParsedMusicLink | null {
  const text = input.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = normalizeHost(url.hostname);
  const segments = url.pathname.split("/").filter(Boolean);

  const videoId = youtubeVideoId(url, host);
  if (videoId) {
    return {
      provider: host.startsWith("music.") ? "youtube-music" : "youtube",
      kind: "track",
      id: videoId,
      url: text,
    };
  }

  if (host === "open.spotify.com" || host === "play.spotify.com") {
    const kind = segments[0];
    const id = segments[1];
    if (!kind || !id || !SPOTIFY_KINDS.includes(kind as MusicLinkKind)) return null;
    return { provider: "spotify", kind: kind as MusicLinkKind, id, url: text };
  }

  if (host === "soundcloud.com" || host.endsWith(".soundcloud.com")) {
    const setIndex = segments.indexOf("sets");
    if (setIndex >= 0) {
      const slug = segments.slice(setIndex + 1).join("/");
      if (slug) return { provider: "soundcloud", kind: "playlist", id: slug, url: text };
    }
    if (segments.length >= 2) {
      return { provider: "soundcloud", kind: "track", id: segments.join("/"), url: text };
    }
    return null;
  }

  if (host === "music.apple.com") {
    const songId = url.searchParams.get("i");
    const songIndex = segments.indexOf("song");
    if (songId) return { provider: "apple-music", kind: "track", id: songId, url: text };
    if (songIndex >= 0 && segments[songIndex + 1]) {
      return { provider: "apple-music", kind: "track", id: segments[songIndex + 1]!, url: text };
    }
    const albumIndex = segments.indexOf("album");
    if (albumIndex >= 0 && segments[albumIndex + 2]) {
      return { provider: "apple-music", kind: "album", id: segments[albumIndex + 2]!, url: text };
    }
    return null;
  }

  if (host === "deezer.com" || host.endsWith(".deezer.com")) {
    for (const kind of DEEZER_KINDS) {
      const index = segments.indexOf(kind);
      const id = index >= 0 ? segments[index + 1] : undefined;
      if (id) return { provider: "deezer", kind, id, url: text };
    }
    return null;
  }

  // Anything else: try the page's Open Graph tags. That covers services such as
  // Tidal that publish their metadata without an API key.
  return { provider: "other", kind: "unknown", id: host, url: text };
}

async function get(url: string, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new MusicLinkError("unreachable");
  }
  if (!response.ok) throw new MusicLinkError("unreachable");
  return response;
}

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

function firstMatch(text: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(text);
  return match?.[1] ? decodeEntities(match[1]).trim() : undefined;
}

function pageTitle(html: string): string | undefined {
  return firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
}

/** Splits "Song - Artist" style titles, keeping the last separator. */
function splitTitleArtist(value: string): { title: string; artist?: string } {
  const index = value.lastIndexOf(" - ");
  if (index <= 0) return { title: value.trim() };
  return { title: value.slice(0, index).trim(), artist: value.slice(index + 3).trim() };
}

function metaProperty(html: string, property: string): string | undefined {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["']`,
    "i",
  );
  const alternate = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${property}["']`,
    "i",
  );
  return firstMatch(html, pattern) ?? firstMatch(html, alternate);
}

function stripLeadingMarks(value: string): string {
  return value.replace(/^[\u200e\u200f\s]+/, "").trim();
}

async function resolveSpotify(link: ParsedMusicLink, signal?: AbortSignal) {
  const html = await (
    await get(`https://open.spotify.com/embed/${link.kind}/${link.id}`, signal)
  ).text();
  const raw = pageTitle(html);
  if (!raw) throw new MusicLinkError("unreachable");
  const cleaned = stripLeadingMarks(raw).replace(/\s*\|\s*Spotify\s*$/i, "");
  const { title, artist } = splitTitleArtist(cleaned);
  if (!title) throw new MusicLinkError("unreachable");
  return { title, ...(artist ? { artist } : {}) };
}

async function resolveSoundCloud(link: ParsedMusicLink, signal?: AbortSignal) {
  const response = await get(
    `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(link.url)}`,
    signal,
  );
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new MusicLinkError("unreachable");
  }
  const source = (data ?? {}) as Record<string, unknown>;
  const raw = typeof source["title"] === "string" ? source["title"] : "";
  const cover = typeof source["thumbnail_url"] === "string" ? source["thumbnail_url"] : undefined;
  const index = raw.toLowerCase().lastIndexOf(" by ");
  const title = (index > 0 ? raw.slice(0, index) : raw).trim();
  const artist = index > 0 ? raw.slice(index + 4).trim() : undefined;
  if (!title) throw new MusicLinkError("unreachable");
  return { title, ...(artist ? { artist } : {}), ...(cover ? { coverUrl: cover } : {}) };
}

async function resolveAppleMusic(link: ParsedMusicLink, signal?: AbortSignal) {
  if (link.kind === "track") {
    const response = await get(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(link.id)}&entity=song&limit=1`,
      signal,
    );
    try {
      const data = (await response.json()) as { resultCount?: number; results?: unknown[] };
      const first = (data.results?.[0] ?? null) as Record<string, unknown> | null;
      const title = typeof first?.["trackName"] === "string" ? first["trackName"] : "";
      const artist = typeof first?.["artistName"] === "string" ? first["artistName"] : undefined;
      const art = typeof first?.["artworkUrl100"] === "string" ? first["artworkUrl100"] : undefined;
      if (title) {
        return {
          title,
          ...(artist ? { artist } : {}),
          ...(art ? { coverUrl: art.replace("100x100", "600x600") } : {}),
        };
      }
    } catch {
      // Fall through to the page title.
    }
  }
  // Albums, playlists and unknown ids: read the public page title.
  const html = await (await get(link.url, signal)).text();
  const raw = pageTitle(html);
  if (!raw) throw new MusicLinkError("unreachable");
  const cleaned = stripLeadingMarks(raw).replace(/\s*[-–—]\s*Apple Music\s*$/i, "");
  const tail = /^([\s\S]+?)\s+by\s+([^–—|]+)$/i.exec(cleaned);
  if (tail?.[1] && tail[2]) {
    const title = tail[1].replace(/\s*[-–—]\s*(Song|Album|Playlist|Single|EP).*$/i, "").trim();
    return { title, artist: tail[2].trim() };
  }
  return { title: cleaned };
}

async function resolveDeezer(link: ParsedMusicLink, signal?: AbortSignal) {
  if (link.kind === "track") {
    const response = await get(
      `https://api.deezer.com/track/${encodeURIComponent(link.id)}`,
      signal,
    );
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const title = typeof data?.["title"] === "string" ? data["title"] : "";
    const artistName = (data?.["artist"] as Record<string, unknown> | undefined)?.["name"];
    const album = data?.["album"] as Record<string, unknown> | undefined;
    const cover = typeof album?.["cover_big"] === "string" ? album["cover_big"] : undefined;
    if (!title) throw new MusicLinkError("unsupported");
    return {
      title,
      ...(typeof artistName === "string" ? { artist: artistName } : {}),
      ...(cover ? { coverUrl: cover } : {}),
    };
  }
  const response = await get(
    `https://api.deezer.com/${link.kind}/${encodeURIComponent(link.id)}`,
    signal,
  );
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const title = typeof data?.["title"] === "string" ? data["title"] : "";
  if (!title) throw new MusicLinkError("unsupported");
  return { title };
}

async function resolveOpenGraph(link: ParsedMusicLink, signal?: AbortSignal) {
  const html = await (await get(link.url, signal)).text();
  const raw = metaProperty(html, "og:title") ?? pageTitle(html);
  if (!raw) throw new MusicLinkError("unsupported");
  // Bot walls (Cloudflare, Akamai…) return a challenge page instead of metadata.
  if (
    /client challenge|just a moment|are you a robot|access denied|attention required/i.test(raw)
  ) {
    throw new MusicLinkError("unsupported");
  }
  const cover = metaProperty(html, "og:image");
  const description = metaProperty(html, "og:description") ?? "";
  const { title, artist } = splitTitleArtist(stripLeadingMarks(raw));
  const described = splitTitleArtist(description.replace(/^Listen to\s+/i, ""));
  return {
    title: title || described.title,
    ...(artist ? { artist } : described.artist ? { artist: described.artist } : {}),
    ...(cover ? { coverUrl: cover } : {}),
  };
}

async function resolveParsed(
  link: ParsedMusicLink,
  signal?: AbortSignal,
): Promise<ResolvedMusicLink> {
  if (link.provider === "youtube" || link.provider === "youtube-music") {
    return {
      provider: link.provider,
      kind: "track",
      title: "",
      trackId: link.id,
      query: link.id,
    };
  }
  // Marea plays songs; lists and albums need their own import flow.
  if (link.kind !== "track" && link.kind !== "unknown") {
    throw new MusicLinkError("unsupported");
  }

  const meta =
    link.provider === "spotify"
      ? await resolveSpotify(link, signal)
      : link.provider === "soundcloud"
        ? await resolveSoundCloud(link, signal)
        : link.provider === "apple-music"
          ? await resolveAppleMusic(link, signal)
          : link.provider === "deezer"
            ? await resolveDeezer(link, signal)
            : await resolveOpenGraph(link, signal);

  const title = meta.title.trim();
  if (!title) throw new MusicLinkError("unsupported");
  const artist = "artist" in meta && meta.artist ? meta.artist.trim() : undefined;
  const coverUrl =
    "coverUrl" in meta && typeof meta.coverUrl === "string" ? meta.coverUrl : undefined;
  const query = [artist, title].filter(Boolean).join(" ").trim() || title;
  return {
    provider: link.provider,
    kind: "track",
    title,
    ...(artist ? { artist } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    query,
    ...(link.provider === "other" ? { host: link.id } : {}),
  };
}

export async function resolveMusicLink(
  input: string,
  signal?: AbortSignal,
): Promise<ResolvedMusicLink> {
  const link = parseMusicLink(input);
  if (!link) throw new MusicLinkError("invalid");
  const key = `${link.provider}:${link.kind}:${link.id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await resolveParsed(link, signal);
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}
