import { useState } from "react";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { LegalMarkdown } from "./LegalMarkdown";

export type LegalDocId = "terms" | "privacy" | "age";

type LegalPageProps = {
  doc: LegalDocId;
  es: string;
  en: string;
};

type Lang = "es" | "en";

const NAV: readonly { id: LegalDocId; href: string; es: string; en: string }[] = [
  { id: "terms", href: "/terms", es: "Términos", en: "Terms" },
  { id: "privacy", href: "/privacy", es: "Privacidad", en: "Privacy" },
  { id: "age", href: "/age", es: "Edad", en: "Age" },
];

const COPY: Record<
  Lang,
  {
    back: string;
    note: string;
    language: string;
    discord: string;
    github: string;
    footer: string;
    nav: string;
  }
> = {
  es: {
    back: "Volver a Marea",
    note: "Música para todas las edades · funciones sociales según tu país",
    language: "Idioma del documento",
    discord: "Comunidad en Discord",
    github: "Repositorio en GitHub",
    footer: "Marea · beta",
    nav: "Documentos legales",
  },
  en: {
    back: "Back to Marea",
    note: "Music for all ages · social features depend on your country",
    language: "Document language",
    discord: "Discord community",
    github: "GitHub repository",
    footer: "Marea · beta",
    nav: "Legal documents",
  },
};

export function LegalPage({ doc, es, en }: LegalPageProps) {
  const [lang, setLang] = useState<Lang>("es");
  const spanish = lang === "es";
  const text = spanish ? es : en;
  const copy = COPY[lang];

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="marea-backdrop pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-60"
      />
      <header className="relative border-b border-foreground/[0.06]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-4 md:px-8">
          <a
            href="/"
            className="flex items-center gap-2.5 rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <img src="/marea-icon.png" alt="" className="size-8 rounded-[9px]" />
            <span className="text-[17px] font-semibold tracking-tight">Marea</span>
            <span className="ml-1 hidden rounded-full border border-foreground/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:inline">
              Legal
            </span>
          </a>

          <nav aria-label={copy.nav} className="hidden items-center gap-1 text-[12.5px] sm:flex">
            {NAV.map((item) => (
              <a
                key={item.id}
                href={item.href}
                aria-current={item.id === doc ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-1.5 font-medium transition-colors",
                  item.id === doc
                    ? "bg-foreground/[0.08] text-foreground"
                    : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                {spanish ? item.es : item.en}
              </a>
            ))}
          </nav>

          <div
            role="group"
            aria-label={copy.language}
            className="inline-flex rounded-full border border-foreground/10 bg-foreground/[0.04] p-0.5"
          >
            {(["es", "en"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors",
                  lang === code
                    ? "bg-headline text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {code}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-3xl px-5 pb-16 pt-7 md:px-8 md:pt-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> {copy.back}
          </a>
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground/70">
            <ShieldCheck className="size-3.5 shrink-0 text-accent" /> {copy.note}
          </span>
        </div>

        <article className="rounded-[22px] border border-foreground/[0.08] bg-card/85 p-6 shadow-[0_30px_90px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl md:p-10">
          <LegalMarkdown source={text} />
        </article>

        <nav aria-label={copy.nav} className="mt-5 grid grid-cols-3 gap-2 sm:hidden">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={item.href}
              aria-current={item.id === doc ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-[11px] border text-[12.5px] font-medium transition-colors",
                item.id === doc
                  ? "border-accent/30 bg-accent/[0.1] text-foreground"
                  : "border-foreground/[0.08] text-muted-foreground hover:text-foreground",
              )}
            >
              {spanish ? item.es : item.en}
            </a>
          ))}
        </nav>

        <footer className="mt-8 flex flex-col items-center gap-3 border-t border-foreground/[0.06] pt-6 text-center text-[11.5px] text-muted-foreground/60 sm:flex-row sm:justify-between sm:text-left">
          <p>© 2026 {copy.footer}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <a
              href="https://discord.gg/7XbMwPkvQ8"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              {copy.discord} <ArrowUpRight className="size-3" />
            </a>
            <a
              href="https://github.com/flufyy-ao-909/marea-music"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              {copy.github} <ArrowUpRight className="size-3" />
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
