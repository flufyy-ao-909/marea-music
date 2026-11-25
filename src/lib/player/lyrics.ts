export interface LyricLine {
  timeMs: number | null;
  text: string;
}

function toMs(stamp: string): number | null {
  const m = stamp.trim().match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$|^(\d+(?:\.\d+)?)s?$/);
  if (!m) return null;
  if (m[4] !== undefined) return Math.round(Number(m[4]) * 1000);
  const h = m[1] !== undefined ? Number(m[1]) : 0;
  return Math.round(((h * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000);
}

export function parseLrc(content: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = raw.replace(/\[[^\]]*\]/g, "").replace(/<[^>]*>/g, "").trim();
    if (!stamps.length) {
      if (text && !/^\[?[a-z]+:/i.test(raw.trim())) out.push({ timeMs: null, text });
      continue;
    }
    for (const s of stamps) out.push({ timeMs: Math.round((Number(s[1]) * 60 + Number(s[2])) * 1000), text });
  }
  return out.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
}

export function parseTtml(content: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const m of content.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)) {
    const begin = (m[1] ?? "").match(/begin="([^"]+)"/)?.[1];
    const text = (m[2] ?? "").replace(/<br\s*\/?>/g, " ").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    if (text) out.push({ timeMs: begin ? toMs(begin) : null, text });
  }
  return out;
}

export function parseLyrics(format: string, content: string): LyricLine[] {
  if (format === "lrc") return parseLrc(content);
  if (format === "ttml") return parseTtml(content);
  if (format === "plain") return content.split(/\r?\n/).map((text) => ({ timeMs: null, text: text.trim() }));
  return [];
}

export function activeLine(lines: LyricLine[], positionMs: number): number {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i]?.timeMs;
    if (t === null || t === undefined) continue;
    if (t <= positionMs + 250) idx = i;
    else break;
  }
  return idx;
}
