// Styles the listener can pick on sign-up. The id is Deezer's genre id, which is
// what the discovery service turns into a chart of real releases.
import type { Locale } from "@/lib/i18n";

export interface GenreStyle {
  id: string;
  label: Record<Locale, string>;
}

export const GENRES: readonly GenreStyle[] = [
  {
    id: "132",
    label: { es: "Pop", en: "Pop", pt: "Pop", fr: "Pop", it: "Pop", de: "Pop" },
  },
  {
    id: "116",
    label: {
      es: "Hip-hop",
      en: "Hip-hop",
      pt: "Hip-hop",
      fr: "Hip-hop",
      it: "Hip-hop",
      de: "Hip-hop",
    },
  },
  {
    id: "122",
    label: {
      es: "Reggaetón",
      en: "Reggaeton",
      pt: "Reggaeton",
      fr: "Reggaeton",
      it: "Reggaeton",
      de: "Reggaeton",
    },
  },
  {
    id: "152",
    label: { es: "Rock", en: "Rock", pt: "Rock", fr: "Rock", it: "Rock", de: "Rock" },
  },
  {
    id: "113",
    label: { es: "Dance", en: "Dance", pt: "Dance", fr: "Dance", it: "Dance", de: "Dance" },
  },
  {
    id: "165",
    label: { es: "R&B", en: "R&B", pt: "R&B", fr: "R&B", it: "R&B", de: "R&B" },
  },
  {
    id: "85",
    label: {
      es: "Alternativo",
      en: "Alternative",
      pt: "Alternativo",
      fr: "Alternatif",
      it: "Alternativo",
      de: "Alternative",
    },
  },
  {
    id: "106",
    label: {
      es: "Electrónica",
      en: "Electronic",
      pt: "Eletrónica",
      fr: "Électro",
      it: "Elettronica",
      de: "Elektronisch",
    },
  },
  {
    id: "197",
    label: { es: "Latino", en: "Latin", pt: "Latino", fr: "Latino", it: "Latino", de: "Latin" },
  },
  {
    id: "169",
    label: {
      es: "Soul y funk",
      en: "Soul & funk",
      pt: "Soul e funk",
      fr: "Soul et funk",
      it: "Soul e funk",
      de: "Soul & Funk",
    },
  },
  {
    id: "71",
    label: { es: "Cumbia", en: "Cumbia", pt: "Cumbia", fr: "Cumbia", it: "Cumbia", de: "Cumbia" },
  },
  {
    id: "129",
    label: { es: "Jazz", en: "Jazz", pt: "Jazz", fr: "Jazz", it: "Jazz", de: "Jazz" },
  },
  {
    id: "98",
    label: {
      es: "Clásica",
      en: "Classical",
      pt: "Clássica",
      fr: "Classique",
      it: "Classica",
      de: "Klassik",
    },
  },
  {
    id: "464",
    label: { es: "Metal", en: "Metal", pt: "Metal", fr: "Metal", it: "Metal", de: "Metal" },
  },
  {
    id: "144",
    label: { es: "Reggae", en: "Reggae", pt: "Reggae", fr: "Reggae", it: "Reggae", de: "Reggae" },
  },
  {
    id: "153",
    label: { es: "Blues", en: "Blues", pt: "Blues", fr: "Blues", it: "Blues", de: "Blues" },
  },
];

export function genreLabel(genre: GenreStyle, locale: Locale): string {
  return genre.label[locale] ?? genre.label.es;
}
