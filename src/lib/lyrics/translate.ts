// Translates lyric lines to the language of the interface. Every request is
// made from the server, so the browser never talks to the translation service
// and there is no key or CORS problem. The result is cached briefly.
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

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const MAX_CHUNK_CHARS = 1100;
const CACHE_TTL_MS = 24 * 60 * 60_000;
const CACHE_LIMIT = 300;

const cache = new Map<string, { at: number; value: string[] }>();

async function requestTranslation(text: string, target: TranslationTarget): Promise<string | null> {
  const params = new URLSearchParams({
    client: "gtx",
    sl: "auto",
    tl: target,
    dt: "t",
    q: text,
  });
  try {
    const response = await fetch(
      `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
      {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(9_000),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as unknown;
    const segments = Array.isArray(body) ? (body[0] as unknown) : null;
    if (!Array.isArray(segments)) return null;
    let out = "";
    for (const segment of segments) {
      if (Array.isArray(segment) && typeof segment[0] === "string") out += segment[0];
    }
    return out;
  } catch {
    return null;
  }
}

async function translateChunk(
  lines: string[],
  target: TranslationTarget,
): Promise<string[] | null> {
  const translated = await requestTranslation(lines.join("\n"), target);
  if (translated !== null) {
    const parts = translated.replace(/\n+$/, "").split("\n");
    if (parts.length === lines.length) {
      return parts.map((part) => part.trim());
    }
  }
  // Line breaks changed in the answer; ask one by one so each line keeps its
  // place under the original lyric.
  const out: string[] = [];
  for (const line of lines) {
    if (!line.trim()) {
      out.push("");
      continue;
    }
    const single = await requestTranslation(line, target);
    if (single === null) return null;
    out.push(single.trim());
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

  const out: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const chunk: string[] = [];
    let chars = 0;
    while (index < lines.length) {
      const line = lines[index] ?? "";
      if (chunk.length && chars + line.length > MAX_CHUNK_CHARS) break;
      chunk.push(line);
      chars += line.length + 1;
      index += 1;
    }
    const translated = await translateChunk(chunk, target);
    if (translated === null) return null;
    out.push(...translated);
  }
  remember(key, out);
  return out;
}
