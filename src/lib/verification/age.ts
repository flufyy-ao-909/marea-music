// Legal version accepted by new accounts and the age rules used by the social
// gate. The SQL function `public.social_min_age` mirrors MIN_AGE_16/15/14 here.

export const LEGAL_VERSION = "2026-12-22";

export const MIN_AGE_DEFAULT = 13;
export const MIN_AGE_14 = new Set(["ES", "AT", "BG", "CY", "IT", "LT", "KR", "CN"]);
export const MIN_AGE_15 = new Set(["FR"]);
export const MIN_AGE_16 = new Set([
  "DE",
  "IE",
  "NL",
  "PL",
  "AU",
  // Resto de la UE/EEE sin edad expresa en la política: se aplica la más alta.
  "HR",
  "CZ",
  "EE",
  "GR",
  "HU",
  "LV",
  "LU",
  "MT",
  "RO",
  "SK",
  "SI",
  "IS",
  "LI",
  "NO",
]);

export function minSocialAge(countryCode: string | null | undefined): number {
  const code = (countryCode ?? "").trim().toUpperCase();
  if (MIN_AGE_16.has(code)) return 16;
  if (MIN_AGE_15.has(code)) return 15;
  if (MIN_AGE_14.has(code)) return 14;
  return MIN_AGE_DEFAULT;
}

export function ageFromBirthDate(birthDate: string, today = new Date()): number {
  const [year, month, day] = birthDate.split("-").map(Number);
  if (!year || !month || !day) return Number.NaN;
  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) age -= 1;
  return age;
}

// ISO 3166-1 alpha-2 codes. Country names come from Intl.DisplayNames so they
// follow the app language without a big translated list.
const CODES =
  "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW";

export const COUNTRY_CODES: readonly string[] = CODES.split(" ");

export function countryName(code: string, locale = "es"): string {
  try {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export function sortedCountries(locale = "es"): { code: string; name: string }[] {
  return COUNTRY_CODES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}
