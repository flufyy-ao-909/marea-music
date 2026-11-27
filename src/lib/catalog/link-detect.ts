// Browser-side helpers for recognising music links in the search box.
import { parseMusicLink, type MusicLinkProvider } from "./links";

const PROVIDER_LABELS: Record<MusicLinkProvider, string> = {
  spotify: "Spotify",
  soundcloud: "SoundCloud",
  "apple-music": "Apple Music",
  deezer: "Deezer",
  youtube: "YouTube",
  "youtube-music": "YouTube Music",
  other: "",
};

export function providerLabel(provider: MusicLinkProvider, host?: string): string {
  return PROVIDER_LABELS[provider] || host || "";
}

/** True when the whole search box is a music link Marea can try to open. */
export function linkOf(value: string) {
  const text = value.trim();
  if (!/^https?:\/\/\S+$/i.test(text)) return null;
  return parseMusicLink(text) ?? null;
}
