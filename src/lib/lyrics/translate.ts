// Translates lyric lines to the language of the interface. Every line travels
// as its own `q` field of the Chrome translate endpoint, which answers with one
// pair [translated, source] per line. That keeps line breaks exact and lets the
// same function run on the server or, if the Worker address is rate-limited, in
// the browser (the endpoint sends `Access-Control-Allow-Origin: *`).
export const TRANSLATION_TARGETS = [
  "es",
  "en",
  "pt",
  "fr",
  "it",
  "de",
  "ru",
  "ja",
  "zh-CN",
  "ko",
] as const;

export type TranslationTarget = (typeof TRANSLATION_TARGETS)[number];

/** The interface locale maps to the translation target; Chinese uses zh-CN. */
export const UI_LOCALE_TARGET: Record<string, TranslationTarget> = {
  es: "es",
  en: "en",
  pt: "pt",
  fr: "fr",
  it: "it",
  de: "de",
  ru: "ru",
  ja: "ja",
  zh: "zh-CN",
  ko: "ko",
};

const ENDPOINT = "https://clients5.google.com/translate_a/t";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const MAX_BATCH_LINES = 20;
const MAX_BATCH_CHARS = 1100;
const ATTEMPTS = 3;
const CACHE_TTL_MS = 24 * 60 * 60_000;
const CACHE_LIMIT = 300;

const cache = new Map<string, { at: number; value: string[] }>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestOnce(lines: string[], target: TranslationTarget): Promise<string[] | null> {
  const params = new URLSearchParams({ client: "dict-chrome-ex", sl: "auto", tl: target });
  for (const line of lines) params.append("q", line);
  const timeout = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(9_000) : null;
  const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    ...(timeout ? { signal: timeout } : {}),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as unknown;
  if (!Array.isArray(body)) return null;
  const out: string[] = [];
  for (const item of body) {
    if (Array.isArray(item) && typeof item[0] === "string") out.push(item[0]);
    else if (typeof item === "string") out.push(item);
    else return null;
  }
  return out.length === lines.length ? out : null;
}

async function requestBatch(lines: string[], target: TranslationTarget): Promise<string[] | null> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      const out = await requestOnce(lines, target);
      if (out) return out;
    } catch {
      // Network error or timeout: wait a moment and ask again.
    }
    if (attempt + 1 < ATTEMPTS) await sleep(350 * (attempt + 1));
  }
  return null;
}

async function translateAll(lines: string[], target: TranslationTarget): Promise<string[] | null> {
  const out: string[] = [];
  let start = 0;
  while (start < lines.length) {
    const indexes: number[] = [];
    let chars = 0;
    let end = start;
    while (end < lines.length && indexes.length < MAX_BATCH_LINES) {
      const line = lines[end] ?? "";
      if (line.trim()) {
        if (indexes.length && chars + line.length > MAX_BATCH_CHARS) break;
        indexes.push(end);
        chars += line.length;
      }
      end += 1;
    }
    if (!indexes.length) {
      // Only blank lines in this slice: nothing to ask the translator.
      out.push(...lines.slice(start, end));
      start = end;
      continue;
    }
    const texts = indexes.map((index) => lines[index] ?? "");
    const translated = await requestBatch(texts, target);
    if (!translated) return null;
    const part = lines.slice(start, end);
    indexes.forEach((lineIndex, position) => {
      part[lineIndex - start] = translated[position] ?? "";
    });
    out.push(...part);
    start = end;
  }
  return out;
}

function remember(key: string, value: string[]): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

export async function translateLyricsLines(
  lines: string[],
  target: TranslationTarget,
): Promise<string[] | null> {
  const key = `${target}|${lines.join("\n")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await translateAll(lines, target);
  if (value) remember(key, value);
  return value;
}
