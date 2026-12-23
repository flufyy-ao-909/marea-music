// Pure queue helpers (shuffle keeps the current track first, like the desktop player).
import type { Track } from "@/lib/music/model";

function primaryArtist(track: Track): string {
  return (track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "").trim().toLowerCase();
}

export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

// Keeps the playing track first and orders the rest so the same artist rarely
// plays twice in a row: groups by artist, shuffles the groups and the songs
// inside each group, then round-robins one song per group at a time.
export function shuffleAround(
  queue: Track[],
  index: number,
  random: () => number = Math.random,
): Track[] {
  const current = queue[index];
  if (!current) return shuffled(queue, random);
  const rest = queue.filter((_, i) => i !== index);

  const groups = new Map<string, Track[]>();
  for (const track of rest) {
    const key = primaryArtist(track) || track.id;
    const group = groups.get(key);
    if (group) group.push(track);
    else groups.set(key, [track]);
  }
  const groupList = [...groups.values()].map((group) => shuffled(group, random));
  for (let i = groupList.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [groupList[i], groupList[j]] = [groupList[j] as Track[], groupList[i] as Track[]];
  }

  const out: Track[] = [];
  let remaining = rest.length;
  while (remaining > 0) {
    for (const group of groupList) {
      if (group.length) {
        out.push(group.shift() as Track);
        remaining -= 1;
      }
    }
  }
  return [current, ...out];
}

export function nextIndex(
  length: number,
  index: number,
  repeat: "off" | "all" | "one",
): number | null {
  if (length === 0) return null;
  if (index + 1 < length) return index + 1;
  return repeat === "all" ? 0 : null;
}

export function previousIndex(
  length: number,
  index: number,
  repeat: "off" | "all" | "one",
): number {
  if (index > 0) return index - 1;
  return repeat === "all" && length > 0 ? length - 1 : 0;
}

export function isYoutubeId(id: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(id);
}
