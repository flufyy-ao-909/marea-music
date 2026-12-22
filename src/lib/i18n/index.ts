// A deliberately small i18n layer: flat keys, plural support ("one|many") and
// `{name}` placeholders. The locale lives in localStorage and the store notifies
// subscribers so switching language re-renders without a reload.
import { useCallback, useSyncExternalStore } from "react";
import { es, type MessageKey } from "./locales/es";
import { en } from "./locales/en";
import { pt } from "./locales/pt";
import { fr } from "./locales/fr";
import { it } from "./locales/it";
import { de } from "./locales/de";
import { ru } from "./locales/ru";
import { ja } from "./locales/ja";
import { zh } from "./locales/zh";
import { ko } from "./locales/ko";

export type { MessageKey };

export type Locale = "es" | "en" | "pt" | "fr" | "it" | "de" | "ru" | "ja" | "zh" | "ko";

export const LOCALES: readonly { id: Locale; label: string; htmlLang: string }[] = [
  { id: "es", label: "Español", htmlLang: "es" },
  { id: "en", label: "English", htmlLang: "en" },
  { id: "pt", label: "Português", htmlLang: "pt" },
  { id: "fr", label: "Français", htmlLang: "fr" },
  { id: "it", label: "Italiano", htmlLang: "it" },
  { id: "de", label: "Deutsch", htmlLang: "de" },
  { id: "ru", label: "Русский", htmlLang: "ru" },
  { id: "ja", label: "日本語", htmlLang: "ja" },
  { id: "zh", label: "中文", htmlLang: "zh-CN" },
  { id: "ko", label: "한국어", htmlLang: "ko" },
];

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = {
  es,
  en,
  pt,
  fr,
  it,
  de,
  ru,
  ja,
  zh,
  ko,
};

const STORAGE_KEY = "marea:locale:v1";
const DEFAULT_LOCALE: Locale = "es";

export type Vars = Record<string, string | number>;

let current: Locale = DEFAULT_LOCALE;
const listeners = new Set<() => void>();

function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && LOCALES.some((locale) => locale.id === value);
}

function fromBrowser(): Locale | null {
  if (typeof navigator === "undefined") return null;
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return null;
}

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale) || locale === current) return;
  current = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Private mode can reject storage; the choice still applies this session.
  }
  applyDocumentLang();
  listeners.forEach((listener) => listener());
}

function applyLocale(next: Locale): void {
  if (next !== current) {
    current = next;
    listeners.forEach((listener) => listener());
  }
  applyDocumentLang();
}

async function localeFromIp(): Promise<Locale | null> {
  try {
    const response = await fetch("/api/locale", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { locale?: unknown };
    return isLocale(data.locale) ? data.locale : null;
  } catch {
    return null;
  }
}

// Call from an effect: localStorage and `document` are browser-only. A manual
// choice saved in Settings wins; otherwise the language follows the IP country
// (then the browser language, then Spanish).
export async function loadLocale(): Promise<void> {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  if (isLocale(stored)) {
    applyLocale(stored);
    return;
  }
  const next = (await localeFromIp()) ?? fromBrowser() ?? DEFAULT_LOCALE;
  applyLocale(next);
}

function applyDocumentLang(): void {
  if (typeof document === "undefined") return;
  const htmlLang = LOCALES.find((locale) => locale.id === current)?.htmlLang ?? "es";
  document.documentElement.lang = htmlLang;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function interpolate(text: string, vars: Vars | undefined): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const raw = DICTIONARIES[locale]?.[key] ?? es[key] ?? key;
  let text = raw;
  if (raw.includes("|")) {
    const [one, many] = raw.split("|");
    const count = Number(vars?.["count"] ?? 0);
    text = count === 1 ? (one ?? raw) : (many ?? one ?? raw);
  }
  return interpolate(text, vars);
}

export function t(key: MessageKey, vars?: Vars): string {
  return translate(current, key, vars);
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, getLocale);
  const translateKey = useCallback(
    (key: MessageKey, vars?: Vars) => translate(locale, key, vars),
    [locale],
  );
  return { locale, setLocale, t: translateKey, locales: LOCALES };
}

export function useT() {
  return useI18n().t;
}
