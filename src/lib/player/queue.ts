// Pure queue helpers (shuffle keeps the current track first, like the desktop player).
import type { Track } from "@/lib/music/model";

export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export function shuffleAround(queue: Track[], index: number, random?: () => number): Track[] {
  const current = queue[index];
  if (!current) return shuffled(queue, random);
  const rest = queue.filter((_, i) => i !== index);
  return [current, ...shuffled(rest, random)];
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
