import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search as SearchIcon, SearchX, X } from "lucide-react";
import { useBackdrop } from "@/components/app/Backdrop";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { TrackList } from "@/components/app/TrackList";
import { Loading } from "@/components/app/Status";
import { LinkImport } from "@/components/app/LinkImport";
import { linkOf } from "@/lib/catalog/link-detect";
import { useSearch } from "@/lib/library/queries";
import { useT, type MessageKey } from "@/lib/i18n";
import { coverOf, largeCover, toClientTrack } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/search")({ head: pageHead("Buscar"), component: Search });

type Filter = "all" | "track" | "artist" | "album" | "playlist";

const FILTERS: { id: Filter; label: MessageKey }[] = [
  { id: "all", label: "search.all" },
  { id: "track", label: "search.tracks" },
  { id: "album", label: "search.albums" },
  { id: "artist", label: "search.artists" },
  { id: "playlist", label: "search.playlists" },
];

const SUGGESTIONS = ["Rosalía", "Daft Punk", "Bad Bunny", "Michael Jackson", "Dua Lipa"];

function Search() {
  const t = useT();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const link = linkOf(debounced);
  const res = useSearch(link ? "" : debounced);
  const items = res.data?.items ?? [];
  const tracks = items.flatMap((item) => (item.type === "track" ? [toClientTrack(item)] : []));
  const artists = items.flatMap((item) => (item.type === "artist" ? [item] : []));
  const albums = items.flatMap((item) => (item.type === "album" ? [item] : []));
  const lists = items.flatMap((item) => (item.type === "playlist" ? [item] : []));
  const show = (type: Exclude<Filter, "all">) => filter === "all" || filter === type;
  const empty = debounced && !link && !res.isLoading && !res.isError && !items.length;
  const visibleCount =
    filter === "all"
      ? items.length
      : filter === "track"
        ? tracks.length
        : filter === "artist"
          ? artists.length
          : filter === "album"
            ? albums.length
            : lists.length;
  const backdrop =
    tracks[0]?.coverUrl ||
    coverOf(albums[0]?.cover) ||
    coverOf(lists[0]?.cover) ||
    coverOf(artists[0]?.cover);
  useBackdrop(backdrop ? largeCover(backdrop) : "/images/liked-cover.svg");

  return (
    <div className="pb-6">
      <div className="sticky top-0 z-10 border-b border-foreground/[0.05] bg-background/85 px-5 pb-3 pt-5 backdrop-blur-xl md:px-7 md:pt-6">
        <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] md:text-[28px]">
          {t("search.title")}
        </h1>
        <label className="mt-2.5 flex h-10 max-w-2xl items-center gap-2.5 rounded-[8px] bg-foreground/[0.05] px-3 transition-colors focus-within:bg-foreground/[0.075] md:h-9 md:rounded-[6px]">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t("search.placeholder")}
            enterKeyHint="search"
            autoComplete="off"
            className="min-w-0 flex-1 appearance-none bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/70 [&::-webkit-search-cancel-button]:hidden md:text-[13.5px]"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("search.clear")}
              className="flex size-8 items-center justify-center rounded-full bg-foreground/10 text-muted-foreground transition-colors hover:text-foreground md:size-6"
            >
              <X className="size-3" />
            </button>
          )}
        </label>
        <div className="no-scrollbar -mx-1 mt-2.5 flex gap-1.5 overflow-x-auto px-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={cn(
                "h-9 shrink-0 rounded-[7px] px-3.5 text-[12px] font-medium transition-colors md:h-7 md:rounded-[6px] md:px-3 md:text-[11.5px]",
                filter === item.id
                  ? "bg-foreground/[0.09] text-foreground ring-1 ring-inset ring-foreground/10"
                  : "bg-foreground/[0.045] text-muted-foreground hover:bg-foreground/[0.075] hover:text-foreground",
              )}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>

      {!debounced && (
        <div className="px-5 pt-6 md:px-7">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted-foreground">
            <SearchIcon className="size-3.5" /> {t("search.tryWith")}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setQ(suggestion)}
                className="h-9 rounded-[7px] bg-foreground/[0.05] px-3.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground md:h-8 md:rounded-[6px] md:px-3 md:text-[12px]"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <div className="mt-7 rounded-[8px] bg-foreground/[0.025] px-6 py-9 text-center">
            <SearchIcon className="mx-auto size-5 text-muted-foreground/60" />
            <p className="mt-2.5 text-[13.5px] font-medium">{t("search.emptyTitle")}</p>
            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-muted-foreground">
              {t("search.emptyText")}
            </p>
          </div>
        </div>
      )}

      {link && <LinkImport url={debounced} />}
      {!link && debounced && res.isLoading && <Loading />}
      {!link && debounced && res.isError && (
        <div className="px-5 pt-6 md:px-7">
          <p className="text-[13px] text-muted-foreground">{t("search.failed")}</p>
          <button
            type="button"
            onClick={() => void res.refetch()}
            className="mt-3 h-8 rounded-[6px] bg-fill px-3.5 text-[12px] font-semibold hover:bg-fill-hover"
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {empty && (
        <div className="px-5 pt-10 text-center md:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-fill text-muted-foreground">
            <SearchX className="size-5" />
          </span>
          <p className="mt-4 text-[16px] font-semibold">
            {t("search.noResults", { query: debounced })}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">{t("search.noResultsText")}</p>
        </div>
      )}

      {show("track") && tracks.length > 0 && (
        <Section
          title={t("search.tracks")}
          subtitle={t("search.results", { count: tracks.length })}
        >
          <div className="px-3 md:px-6">
            <TrackList tracks={tracks.slice(0, 18)} context={`search:${debounced}`} />
          </div>
        </Section>
      )}
      {show("artist") && artists.length > 0 && (
        <Section title={t("search.artists")}>
          <Shelf>
            {artists.map((artist) => (
              <MediaCard
                key={artist.id}
                round
                link={{ to: "/artist/$id", params: { id: artist.id } }}
                cover={coverOf(artist.cover)}
                title={artist.name}
                subtitle={t("common.artist")}
              />
            ))}
          </Shelf>
        </Section>
      )}
      {show("album") && albums.length > 0 && (
        <Section title={t("search.albums")}>
          <Shelf>
            {albums.map((album) => (
              <MediaCard
                key={album.id}
                link={{ to: "/album/$id", params: { id: album.id } }}
                cover={coverOf(album.cover)}
                title={album.title}
                subtitle={album.artists?.map((artist) => artist.name).join(", ") ?? ""}
              />
            ))}
          </Shelf>
        </Section>
      )}
      {show("playlist") && lists.length > 0 && (
        <Section title={t("search.playlists")}>
          <Shelf>
            {lists.map((playlist) => (
              <MediaCard
                key={playlist.id}
                link={{ to: "/collection/$id", params: { id: playlist.id } }}
                cover={coverOf(playlist.cover)}
                title={playlist.title}
                subtitle={playlist.author ?? t("search.playlists")}
              />
            ))}
          </Shelf>
        </Section>
      )}
      {debounced && !res.isLoading && !res.isError && items.length > 0 && visibleCount === 0 && (
        <div className="px-5 pt-10 text-center md:px-8">
          <p className="text-[15px] font-medium">{t("search.filterEmpty")}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{t("search.filterEmptyText")}</p>
        </div>
      )}
    </div>
  );
}
