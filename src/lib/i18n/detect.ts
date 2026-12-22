// Automatic language detection by IP country (Cloudflare `cf-ipcountry`) with
// Accept-Language as the fallback when the country is unknown.

export type SupportedLocale = "es" | "en" | "pt" | "fr" | "it" | "de" | "ru" | "ja" | "zh" | "ko";

const COUNTRY_LOCALE: Record<string, SupportedLocale> = {
  // Español
  ES: "es",
  MX: "es",
  AR: "es",
  BO: "es",
  CL: "es",
  CO: "es",
  CR: "es",
  CU: "es",
  DO: "es",
  EC: "es",
  SV: "es",
  GT: "es",
  HN: "es",
  NI: "es",
  PA: "es",
  PY: "es",
  PE: "es",
  PR: "es",
  UY: "es",
  VE: "es",
  GQ: "es",
  // Português
  PT: "pt",
  BR: "pt",
  AO: "pt",
  MZ: "pt",
  CV: "pt",
  GW: "pt",
  ST: "pt",
  TL: "pt",
  // Français
  FR: "fr",
  BE: "fr",
  LU: "fr",
  MC: "fr",
  SN: "fr",
  CI: "fr",
  CM: "fr",
  ML: "fr",
  BF: "fr",
  NE: "fr",
  TG: "fr",
  BJ: "fr",
  GA: "fr",
  CG: "fr",
  CD: "fr",
  MG: "fr",
  HT: "fr",
  // Italiano
  IT: "it",
  SM: "it",
  VA: "it",
  // Deutsch
  DE: "de",
  AT: "de",
  CH: "de",
  LI: "de",
  // Русский
  RU: "ru",
  BY: "ru",
  KZ: "ru",
  KG: "ru",
  // 日本語
  JP: "ja",
  // 中文
  CN: "zh",
  TW: "zh",
  HK: "zh",
  MO: "zh",
  // 한국어
  KR: "ko",
  KP: "ko",
};

const SUPPORTED: readonly SupportedLocale[] = [
  "es",
  "en",
  "pt",
  "fr",
  "it",
  "de",
  "ru",
  "ja",
  "zh",
  "ko",
];

function asSupported(value: string | null | undefined): SupportedLocale | null {
  const code = (value ?? "").toLowerCase().split("-")[0];
  return SUPPORTED.find((locale) => locale === code) ?? null;
}

// Returns null when there is no usable country (local dev, Tor, unknown) so
// the caller can fall back to Accept-Language. Any other country without a
// specific supported language uses English.
export function resolveLocaleFromCountry(
  country: string | null | undefined,
): SupportedLocale | null {
  const code = (country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return null;
  return COUNTRY_LOCALE[code] ?? "en";
}

export function localeFromAcceptLanguage(
  header: string | null | undefined,
): SupportedLocale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [rawTag = "", ...params] = part.trim().split(";");
      const qParam = params.find((param) => param.trim().startsWith("q="));
      const q = qParam ? Number(qParam.split("=")[1]) : 1;
      return { tag: rawTag.trim(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((item) => item.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const item of ranked) {
    if (item.tag === "*") continue;
    const locale = asSupported(item.tag);
    if (locale) return locale;
  }
  return null;
}

export function resolveRequestLocale(
  country: string | null | undefined,
  acceptLanguage: string | null | undefined,
): SupportedLocale {
  return resolveLocaleFromCountry(country) ?? localeFromAcceptLanguage(acceptLanguage) ?? "es";
}
