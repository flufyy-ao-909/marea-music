import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Cover } from "./Cover";
import { useArtistSearch, useDiscoveryTracks, useSaveTaste, useTaste } from "@/lib/library/queries";
import { GENRES, genreLabel } from "@/lib/taste/genres";
import type { TasteArtist } from "@/lib/taste/taste";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MIN_ARTISTS = 3;
const MAX_ARTISTS = 12;

const sameArtist = (a: TasteArtist, b: TasteArtist) =>
  a.name.toLowerCase() === b.name.toLowerCase();

// Spotify-style sign-up step: pick a few artists and styles so "Descubrimiento
// de hoy" starts from the listener instead of from the global chart.
export function TastePicker({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const taste = useTaste();
  const save = useSaveTaste();
  const popular = useDiscoveryTracks();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [artists, setArtists] = useState<TasteArtist[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  // Start from what the account already has, so this also works as an editor.
  useEffect(() => {
    if (touched || !taste.data) return;
    setArtists(taste.data.artists);
    setGenres(taste.data.genres);
  }, [taste.data, touched]);

  const search = useArtistSearch(debounced);

  // Without a query, show the artists behind today's chart as suggestions.
  const suggestions = useMemo<TasteArtist[]>(() => {
    const seen = new Set<string>();
    const out: TasteArtist[] = [];
    for (const track of popular.data ?? []) {
      for (const artist of track.artistList ?? [{ name: track.artists }]) {
        const name = artist.name.trim();
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        out.push({
          id: artist.id ?? name,
          name,
          ...(track.coverUrl ? { coverUrl: track.coverUrl } : {}),
        });
        if (out.length >= 18) return out;
      }
    }
    return out;
  }, [popular.data]);

  const searching = debounced.length >= 2;
  const results = useMemo<TasteArtist[]>(() => {
    if (!searching) return suggestions;
    return (search.data ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      ...(item.cover?.url ? { coverUrl: item.cover.url } : {}),
    }));
  }, [searching, search.data, suggestions]);
  const full = artists.length >= MAX_ARTISTS;
  const missing = Math.max(0, MIN_ARTISTS - artists.length);

  const pickArtist = (artist: TasteArtist) => {
    setTouched(true);
    setArtists((current) => {
      if (current.some((item) => sameArtist(item, artist))) {
        return current.filter((item) => !sameArtist(item, artist));
      }
      return current.length >= MAX_ARTISTS ? current : [...current, artist];
    });
  };

  const finish = async (skip: boolean) => {
    try {
      await save.mutateAsync(
        skip ? { artists: [], genres: [], done: true } : { artists, genres, done: true },
      );
      if (!skip) toast.success(t("taste.saved"));
      onClose();
    } catch {
      toast.error(t("taste.error"));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("taste.title")}
      className="fixed inset-0 z-[60] flex flex-col bg-card"
    >
      <header className="flex items-center justify-between gap-3 border-b border-foreground/[0.06] px-5 pb-3 pt-[max(env(safe-area-inset-top),16px)] md:px-8">
        <span className="flex items-center gap-2.5">
          <img src="/marea-icon.png" alt="" className="size-8 rounded-[9px]" />
          <span className="text-[15px] font-semibold tracking-tight">Marea</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="text-[12px] text-muted-foreground">
            {t("taste.selected", { count: artists.length })}
          </span>
          <button
            type="button"
            onClick={() => void finish(true)}
            disabled={save.isPending}
            className="rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium text-foreground/50 transition-colors hover:bg-foreground/[0.07] hover:text-foreground disabled:opacity-40"
          >
            {t("taste.skip")}
          </button>
        </span>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-6 md:px-8">
        <h1 className="max-w-[620px] text-[22px] font-semibold leading-[1.15] tracking-[-0.02em] md:text-[26px]">
          {t("taste.title")}
        </h1>
        <p className="mt-1.5 max-w-[560px] text-[12.5px] leading-relaxed text-muted-foreground">
          {t("taste.subtitle")}
        </p>

        <section className="mt-7">
          <h2 className="text-[13.5px] font-semibold">{t("taste.artistsTitle")}</h2>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t("taste.artistsHint")}</p>

          <label className="mt-3 flex h-10 max-w-[420px] items-center gap-2 rounded-[8px] border border-foreground/[0.07] bg-foreground/[0.05] px-3 sm:h-9 sm:rounded-[6px]">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("taste.search")}
              aria-label={t("taste.search")}
              className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground/60"
            />
          </label>

          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
            {searching ? t("taste.results") : t("taste.popular")}
          </p>

          {!results.length ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              {searching && !search.isLoading ? t("taste.noResults") : ""}
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-5 md:grid-cols-7">
              {results.map((artist) => {
                const selected = artists.some((item) => sameArtist(item, artist));
                const disabled = !selected && full;
                return (
                  <button
                    key={`${artist.id}:${artist.name}`}
                    type="button"
                    onClick={() => pickArtist(artist)}
                    aria-pressed={selected}
                    disabled={disabled}
                    className={cn(
                      "group flex flex-col items-center gap-1.5 rounded-[8px] p-1.5 text-center transition-colors",
                      selected ? "bg-foreground/[0.08]" : "hover:bg-foreground/[0.04]",
                      disabled && "opacity-40",
                    )}
                  >
                    <span className="relative block w-full">
                      <Cover src={artist.coverUrl} round className="aspect-square w-full" />
                      {selected && (
                        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55">
                          <Check className="size-6 text-white" />
                        </span>
                      )}
                    </span>
                    <span className="line-clamp-1 w-full text-[12px] font-medium">
                      {artist.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">{t("taste.genresTitle")}</h2>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t("taste.genresHint")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {GENRES.map((genre) => {
              const selected = genres.includes(genre.id);
              return (
                <button
                  key={genre.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setTouched(true);
                    setGenres((current) =>
                      current.includes(genre.id)
                        ? current.filter((id) => id !== genre.id)
                        : [...current, genre.id],
                    );
                  }}
                  className={cn(
                    "h-7 rounded-[6px] border px-2.5 text-[11.5px] font-medium transition-colors",
                    selected
                      ? "border-headline/50 bg-headline text-background"
                      : "border-foreground/10 bg-foreground/[0.04] text-foreground/65 hover:border-foreground/20 hover:text-foreground",
                  )}
                >
                  {genreLabel(genre, locale)}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="border-t border-foreground/[0.06] px-5 py-3 pb-[max(env(safe-area-inset-bottom),12px)] md:px-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-muted-foreground">
            {missing > 0 ? t("taste.needMore", { count: missing }) : ""}
          </p>
          <button
            type="button"
            onClick={() => void finish(false)}
            disabled={missing > 0 || save.isPending}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-headline px-4 text-[12px] font-semibold text-background transition duration-200 active:scale-[0.98] disabled:opacity-40"
          >
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {t("taste.continue")}
          </button>
        </div>
      </footer>
    </div>
  );
}
