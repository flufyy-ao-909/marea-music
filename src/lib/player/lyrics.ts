export interface LyricWord {
  timeMs: number;
  endMs: number;
  text: string;
  background?: boolean;
}

export interface LyricLine {
  timeMs: number | null;
  endMs?: number;
  text: string;
  words?: LyricWord[];
  background?: boolean;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(parseInt(lower.slice(1), 10));
    return NAMED_ENTITIES[lower] ?? match;
  });
}

function stripTags(html: string): string {
  return decodeXml(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function toMs(stamp: string): number | null {
  const m = stamp.trim().match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$|^(\d+(?:\.\d+)?)s?$/);
  if (!m) return null;
  if (m[4] !== undefined) return Math.round(Number(m[4]) * 1000);
  const h = m[1] !== undefined ? Number(m[1]) : 0;
  return Math.round(((h * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000);
}

function isBackground(text: string): boolean {
  return /^\([^)]*\)$/.test(text.trim());
}

export function parseLrc(content: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const withoutLineStamps = raw.replace(/\[[^\]]*\]/g, "");
    const text = withoutLineStamps.replace(/<[^>]*>/g, "").trim();
    if (!stamps.length) {
      if (text && !/^\[?[a-z]+:/i.test(raw.trim())) out.push({ timeMs: null, text });
      continue;
    }

    // Enhanced LRC adds word timings inline: [00:12.00]<00:12.00>Hello <00:12.40>world
    const wordTags = [...withoutLineStamps.matchAll(/<(\d+):(\d+(?:\.\d+)?)>/g)];
    const words: LyricWord[] = [];
    if (wordTags.length && stamps.length === 1) {
      for (let index = 0; index < wordTags.length; index++) {
        const tag = wordTags[index];
        if (!tag) continue;
        const startMs = Math.round((Number(tag[1]) * 60 + Number(tag[2])) * 1000);
        const from = (tag.index ?? 0) + tag[0].length;
        const to = wordTags[index + 1]?.index ?? withoutLineStamps.length;
        const word = withoutLineStamps
          .slice(from, to)
          .replace(/<[^>]*>/g, "")
          .replace(/\s+/g, " ");
        if (word.trim()) {
          words.push({
            timeMs: startMs,
            endMs: startMs + 600,
            text: word,
          });
        }
      }
    }

    for (const s of stamps) {
      out.push({
        timeMs: Math.round((Number(s[1]) * 60 + Number(s[2])) * 1000),
        text: text || "♪",
        ...(words.length ? { words } : {}),
        ...(isBackground(text) ? { background: true } : {}),
      });
    }
  }
  return out.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
}

// TTML lyrics can carry word timings in spans. Keeping them lets the active
// line fill word by word instead of jumping between whole lines.
export function parseTtml(content: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const match of content.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = match[1] ?? "";
    const inner = match[2] ?? "";
    const begin = attrs.match(/begin="([^"]+)"/)?.[1];
    const end = attrs.match(/end="([^"]+)"/)?.[1];
    const lineTime = begin ? toMs(begin) : null;
    const lineEnd = end ? toMs(end) : null;
    const words: LyricWord[] = [];
    let cursor = 0;

    for (const span of inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)) {
      const index = span.index ?? 0;
      const between = stripTags(inner.slice(cursor, index));
      if (between) {
        words.push({
          timeMs: lineTime ?? 0,
          endMs: lineEnd ?? lineTime ?? 0,
          text: `${between} `,
        });
      }
      const spanAttrs = span[1] ?? "";
      const spanBegin = spanAttrs.match(/begin="([^"]+)"/)?.[1];
      const spanEnd = spanAttrs.match(/end="([^"]+)"/)?.[1];
      const text = stripTags(span[2] ?? "");
      if (text) {
        const start = spanBegin ? toMs(spanBegin) : lineTime;
        const finish = spanEnd ? toMs(spanEnd) : null;
        words.push({
          timeMs: start ?? lineTime ?? 0,
          endMs: finish ?? lineEnd ?? start ?? lineTime ?? 0,
          text: `${text} `,
          ...(/(?:ttm:role|role)="x-bg"/i.test(spanAttrs) ? { background: true } : {}),
        });
      }
      cursor = index + span[0].length;
    }

    const tail = stripTags(inner.slice(cursor));
    if (tail) {
      words.push({
        timeMs: lineTime ?? 0,
        endMs: lineEnd ?? lineTime ?? 0,
        text: tail,
      });
    }

    const text = stripTags(inner);
    if (!text && lineTime === null) continue;
    const normalized = words
      .map((w) => ({ ...w, text: w.text.replace(/\s+/g, " ") }))
      .filter((w) => w.text.trim());
    out.push({
      timeMs: lineTime,
      ...(lineEnd !== null ? { endMs: lineEnd } : {}),
      text: text || "♪",
      ...(normalized.length ? { words: normalized } : {}),
      ...(isBackground(text) ? { background: true } : {}),
    });
  }
  return out;
}

function parseRichsync(content: string): LyricLine[] | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const rows = JSON.parse(trimmed) as Array<{
      ts?: number;
      te?: number;
      l?: Array<{ c: string; o?: number }>;
    }>;
    if (!Array.isArray(rows) || !rows.length || typeof rows[0]?.ts !== "number") return null;
    return rows.flatMap((row) => {
      if (typeof row.ts !== "number") return [];
      const start = Math.round(row.ts * 1000);
      const end = typeof row.te === "number" ? Math.round(row.te * 1000) : start;
      const raw = Array.isArray(row.l) ? row.l : [];
      const merged: Array<{ c: string; o?: number }> = [];
      for (const part of raw) {
        if (!part || typeof part.c !== "string") continue;
        if (!part.c.trim()) {
          const previous = merged[merged.length - 1];
          if (previous) previous.c += part.c;
        } else {
          merged.push({ ...part });
        }
      }
      const words: LyricWord[] = merged.map((part, index) => {
        const rawOffset = Math.round((part.o ?? 0) * 1000);
        const wordStart = rawOffset >= start ? rawOffset : start + rawOffset;
        const nextOffset = merged[index + 1]?.o;
        const nextStart =
          nextOffset === undefined
            ? end
            : Math.round(nextOffset * 1000) >= start
              ? Math.round(nextOffset * 1000)
              : start + Math.round(nextOffset * 1000);
        return {
          timeMs: wordStart,
          endMs: Math.max(wordStart, nextStart),
          text: part.c,
        };
      });
      const text = merged
        .map((part) => part.c)
        .join("")
        .trim();
      return [
        {
          timeMs: start,
          endMs: end,
          text: text || "♪",
          ...(words.length ? { words } : {}),
          ...(isBackground(text) ? { background: true } : {}),
        },
      ];
    });
  } catch {
    return null;
  }
}

function parseQrc(content: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const match = raw.match(/^\[(\d+),(\d+)\](.*)$/);
    if (!match) continue;
    const start = Number(match[1]);
    const duration = Number(match[2]);
    const body = match[3] ?? "";
    const words: LyricWord[] = [];
    for (const word of body.matchAll(/\((\d+),(\d+)\)([^()]*)/g)) {
      const text = word[3] ?? "";
      if (!text.trim()) continue;
      words.push({
        timeMs: start + Number(word[1]),
        endMs: start + Number(word[1]) + Number(word[2]),
        text,
      });
    }
    const text = body.replace(/\(\d+,\d+\)/g, "").trim();
    if (!text) continue;
    out.push({
      timeMs: start,
      endMs: start + duration,
      text,
      ...(words.length ? { words } : {}),
      ...(isBackground(text) ? { background: true } : {}),
    });
  }
  return out;
}

function parsePlain(content: string): LyricLine[] {
  return content
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({
      timeMs: null,
      text,
      ...(isBackground(text) ? { background: true } : {}),
    }));
}

// Some providers label a payload with the wrong format. Inspecting the content is
// cheap and keeps otherwise usable lyrics from failing on a metadata mistake.
function parseByContent(content: string): LyricLine[] | null {
  const trimmed = content.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("[") && /^\[\d+,\d+\]/m.test(trimmed)) return parseQrc(trimmed);
  if (/<tt\b/i.test(trimmed) || /<p\b[^>]*\bbegin=/i.test(trimmed)) return parseTtml(trimmed);
  const richsync = parseRichsync(trimmed);
  if (richsync?.length) return richsync;
  if (/^\[\d+:\d+(?:\.\d+)?\]/m.test(trimmed)) return parseLrc(trimmed);
  return null;
}

export function parseLyrics(format: string, content: string): LyricLine[] {
  const value = format.toLowerCase();
  if (value === "lrc") return parseLrc(content);
  if (value === "ttml" || value === "xml") return parseTtml(content);
  if (value === "richsync" || value === "json") return parseRichsync(content) ?? parseLrc(content);
  if (value === "qrc") return parseQrc(content);
  if (value === "plain") return parsePlain(content);
  return parseByContent(content) ?? parseRichsync(content) ?? parseLrc(content);
}

// The list is sorted by time, so the active line is the last one that already
// started. A binary search keeps the player clock independent of lyric length.
export function activeLine(lines: LyricLine[], positionMs: number): number {
  const target = positionMs + 120;
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const time = lines[mid]?.timeMs;
    if (time === null || time === undefined) {
      // Unsynced lines sort to the front; they can never be the active one.
      low = mid + 1;
      continue;
    }
    if (time <= target) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

export function isSynced(lines: LyricLine[]): boolean {
  return lines.some((line) => line.timeMs !== null);
}
