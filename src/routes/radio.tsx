import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, Pause, Play, Plus, Radio as RadioIcon, RefreshCw, Sparkles } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState } from "@/components/app/Status";
import { pageHead } from "@/lib/head";
import { useDislikedTracks, useLikedTracks } from "@/lib/library/queries";
import {
  loadMoreTracks,
  PERSONAL_STATION_ID,
  RADIO_MOODS,
  RADIO_STATIONS,
  recentStationIds,
  rememberStation,
  stationById,
  usePersonalRadio,
  useRadioStation,
  type RadioMood,
  type RadioStation,
} from "@/lib/music/radio";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import type { Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/radio")({
  head: pageHead("Radios"),
  component: Radio,
});

/**
 * Station art in the same printed-dot language as the Mi Wave mixes: halftone
 * texture, the Marea wave mark and a big two-digit station number.
 */
function StationCard({
  station,
  index,
  active,
  loading,
  onSelect,
}: {
  station: RadioStation;
  index: number;
  active: boolean;
  loading: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className="group block min-w-0 text-left outline-none"
    >
      <span
        className={cn(
          "relative block aspect-square overflow-hidden rounded-[10px] bg-card transition-transform group-active:scale-[0.98]",
          active && "ring-2 ring-headline",
        )}
        style={{
          background: `linear-gradient(150deg, ${station.accent} 0%, color-mix(in oklab, ${station.accent} 28%, #0c0e0a) 62%, #0c0e0a 100%)`,
        }}
      >
        <span
          aria-hidden
          className="halftone-fallback absolute inset-0 opacity-70 mix-blend-overlay"
        />
        <span
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(circle_at_28%_12%,rgba(255,255,255,0.22),transparent_60%)]"
        />
        <img
          src="/marea-mark.png"
          alt=""
          draggable={false}
          className="pointer-events-none absolute left-2 top-2 w-6 select-none opacity-95 brightness-0 invert drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] md:left-2.5 md:top-2.5 md:w-7"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-2 flex items-baseline gap-1 px-2.5">
          <span className="font-display text-[12px] font-extrabold uppercase leading-[0.9] tracking-[0.02em] text-foreground/70">
            Radio
          </span>
          <span className="font-display text-[30px] font-extrabold leading-[0.82] tracking-[-0.07em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] md:text-[34px]">
            {String(index).padStart(2, "0")}
          </span>
        </span>
        <span className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-headline text-background shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-transform group-hover:scale-105">
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Play className="size-3.5 translate-x-px fill-current" />
          )}
        </span>
      </span>
      <span className="mt-2 block truncate text-[13.5px] font-semibold text-white">
        {station.title}
      </span>
      <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-foreground/45">
        {station.description}
      </span>
    </button>
  );
}

function Radio() {
  const [active, setActive] = useState<string>(RADIO_STATIONS[0]?.id ?? "");
  const [variety, setVariety] = useState(0);
  const [mood, setMood] = useState<RadioMood | "todo">("todo");
  const [extra, setExtra] = useState<Track[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const played = useRef<string | null>(null);
  const [recent] = useState<string[]>(() => recentStationIds());

  const liked = useLikedTracks();
  const disliked = useDislikedTracks();

  const likedTracks = useMemo(() => (liked.data ?? []).filter((track) => track.id), [liked.data]);
  const blocked = useMemo(
    () => (disliked.data ?? []).map((track) => track.id).filter(Boolean),
    [disliked.data],
  );
  const blockedSet = useMemo(() => new Set(blocked), [blocked]);

  const personal = active === PERSONAL_STATION_ID;
  const station = stationById(active);
  const stationQuery = useRadioStation(personal ? null : active, variety, blocked);
  const personalQuery = usePersonalRadio(
    likedTracks.map((track) => track.id),
    variety,
    blocked,
  );
  const query = personal ? personalQuery : stationQuery;

  // A disabled query stays "pending" forever, so the empty personal station
  // must not be mistaken for a loading one.
  const pending = (!personal || likedTracks.length > 0) && query.isPending;

  const base = useMemo(() => query.data ?? [], [query.data]);
  const tracks = useMemo(() => {
    const seen = new Set<string>();
    return [...base, ...extra].filter((track) => {
      if (!track.id || seen.has(track.id)) return false;
      seen.add(track.id);
      return true;
    });
  }, [base, extra]);

  useBackdrop(tracks[0]?.coverUrl);

  const playing = usePlayer((state) => ({
    id: currentTrack(state)?.id,
    ctx: state.context,
    isPlaying: state.isPlaying,
  }));
  const context = `radio:${active}`;
  const isStationPlaying = playing.ctx === context && playing.isPlaying;

  // Play as soon as the station resolves, but only once per tanda.
  useEffect(() => {
    if (!active || !base.length) return;
    const key = `${active}:${variety}`;
    if (played.current === key) return;
    played.current = key;
    player().playTracks(base, 0, context);
  }, [active, variety, base, context]);

  useEffect(() => {
    setExtra([]);
  }, [active, variety]);

  const start = (id: string) => {
    rememberStation(id);
    if (id === active) {
      if (tracks.length) {
        played.current = `${id}:${variety}`;
        if (playing.ctx === `radio:${id}`) player().toggle();
        else player().playTracks(tracks, 0, `radio:${id}`);
      }
      return;
    }
    played.current = null;
    setActive(id);
  };

  const shuffleStation = () => {
    played.current = null;
    setExtra([]);
    setVariety((current) => current + 1);
  };

  const loadMore = useCallback(async () => {
    if (!station || loadingMore) return;
    setLoadingMore(true);
    try {
      const more = await loadMoreTracks(station, tracks, blockedSet, variety);
      setExtra((current) => [...current, ...more]);
    } finally {
      setLoadingMore(false);
    }
  }, [station, tracks, blockedSet, loadingMore, variety]);

  const visibleStations = useMemo(
    () => RADIO_STATIONS.filter((item) => mood === "todo" || item.mood === mood),
    [mood],
  );

  return (
    <div className="pb-8">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="flex items-center gap-2.5 font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          <RadioIcon className="size-7 md:size-9" /> Radios
        </h1>
        <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-foreground/45 md:text-[14px]">
          {RADIO_STATIONS.length} emisoras con canciones que ya conoces. Elige una y Marea sigue
          encadenando temas parecidos sin parar.
        </p>
      </div>

      <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto px-5 md:px-8">
        {RADIO_MOODS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMood(item.id)}
            aria-pressed={mood === item.id}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-[12px] font-semibold transition-colors",
              mood === item.id
                ? "border-transparent bg-headline text-background"
                : "border-foreground/10 bg-foreground/[0.04] text-foreground/60 hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
        <Link
          to="/cinta"
          aria-label="La cinta"
          title="Cinta 01"
          className="ml-auto h-8 shrink-0 rounded-full border border-dashed border-foreground/10 px-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-foreground/20 transition-colors hover:border-foreground/25 hover:text-foreground/65"
        >
          C-60
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 px-5 sm:grid-cols-3 md:px-8 lg:grid-cols-4">
        {mood === "todo" && (
          <button
            type="button"
            onClick={() => (likedTracks.length ? start(PERSONAL_STATION_ID) : undefined)}
            aria-pressed={personal}
            disabled={!likedTracks.length}
            className={cn(
              "group block min-w-0 text-left outline-none",
              !likedTracks.length && "opacity-60",
            )}
          >
            <span
              className={cn(
                "relative block aspect-square overflow-hidden rounded-[10px] bg-card transition-transform group-active:scale-[0.98]",
                personal && "ring-2 ring-headline",
              )}
              style={{
                background:
                  "radial-gradient(circle at 24% 10%, rgba(201,221,147,0.42), transparent 62%), linear-gradient(150deg, #3d4a2a 0%, #1a2015 58%, #0c0e0a 100%)",
              }}
            >
              <span
                aria-hidden
                className="halftone-fallback absolute inset-0 opacity-60 mix-blend-overlay"
              />
              <img
                src="/marea-mark.png"
                alt=""
                draggable={false}
                className="pointer-events-none absolute left-2 top-2 w-6 select-none opacity-95 brightness-0 invert drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] md:left-2.5 md:top-2.5 md:w-7"
              />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 via-black/10 to-transparent"
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-2 flex items-baseline gap-1 px-2.5">
                <span className="font-display text-[12px] font-extrabold uppercase leading-[0.9] tracking-[0.02em] text-foreground/70">
                  Tu
                </span>
                <span className="font-display text-[30px] font-extrabold leading-[0.82] tracking-[-0.07em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] md:text-[34px]">
                  Wave
                </span>
              </span>
              <span className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-headline text-background shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-transform group-hover:scale-105">
                <Sparkles className="size-4" />
              </span>
            </span>
            <span className="mt-2 block truncate text-[13.5px] font-semibold text-white">
              Para ti
            </span>
            <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-foreground/45">
              {likedTracks.length
                ? `Nace de tus ${likedTracks.length} favoritos y de lo que suena parecido.`
                : "Dale me gusta a unas canciones y esta estación se arma sola."}
            </span>
          </button>
        )}

        {visibleStations.map((item) => {
          const isActive = item.id === active;
          const loading = isActive && (query.isPending || (query.isFetching && !tracks.length));
          const index = RADIO_STATIONS.findIndex((entry) => entry.id === item.id) + 1;
          return (
            <StationCard
              key={item.id}
              station={item}
              index={index}
              active={isActive}
              loading={loading}
              onSelect={() => start(item.id)}
            />
          );
        })}
      </div>

      {recent.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-1.5 px-5 md:px-8">
          <span className="text-[11px] uppercase tracking-[0.14em] text-foreground/30">Recientes</span>
          {recent.map((id) => {
            const item = id === PERSONAL_STATION_ID ? null : stationById(id);
            const label = id === PERSONAL_STATION_ID ? "Para ti" : item?.title;
            if (!label) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => start(id)}
                className={cn(
                  "h-7 rounded-full border px-2.5 text-[11.5px] transition-colors",
                  id === active
                    ? "border-headline/60 bg-headline/15 text-headline"
                    : "border-foreground/10 bg-foreground/[0.03] text-foreground/60 hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-8 px-5 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Cover
              src={tracks[0]?.coverUrl}
              alt={personal ? "Para ti" : (station?.title ?? "Radio")}
              className="size-16 rounded-[12px] md:size-20"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-foreground/35">
                {personal ? "Hecha con tus favoritos" : "Estación"}
              </p>
              <h2 className="truncate font-display text-[24px] font-semibold tracking-[-0.04em] md:text-[28px]">
                {personal ? "Para ti" : (station?.title ?? "Radio")}
              </h2>
              <p className="mt-0.5 truncate text-[12px] text-foreground/40">
                {pending
                  ? "Buscando canciones…"
                  : `${tracks.length} canciones${isStationPlaying ? " · sonando" : ""}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!tracks.length) return;
                if (isStationPlaying) player().pause();
                else if (playing.ctx === context) player().toggle();
                else {
                  played.current = `${active}:${variety}`;
                  player().playTracks(tracks, 0, context);
                }
              }}
              disabled={!tracks.length}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-headline px-3.5 text-[12.5px] font-semibold text-background transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              {isStationPlaying ? (
                <>
                  <Pause className="size-3.5 fill-current" /> Pausar
                </>
              ) : (
                <>
                  <Play className="size-3.5 fill-current" /> Reproducir
                </>
              )}
            </button>
            <button
              type="button"
              onClick={shuffleStation}
              disabled={query.isFetching}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-foreground/[0.06] px-3 text-[12.5px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/[0.1] disabled:opacity-40"
            >
              <RefreshCw className={cn("size-3.5", query.isFetching && "animate-spin")} />
              Otra tanda
            </button>
          </div>
        </div>

        {pending ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3 rounded-[10px] bg-foreground/[0.02] p-2"
              >
                <div className="size-10 animate-pulse rounded-[7px] bg-foreground/[0.06]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/5 animate-pulse rounded-full bg-foreground/[0.07]" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-foreground/[0.05]" />
                </div>
              </div>
            ))}
          </div>
        ) : tracks.length ? (
          <>
            <TrackList tracks={tracks} context={context} className="mt-4" />
            {station && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-foreground/10 bg-foreground/[0.03] px-3.5 text-[12.5px] font-semibold text-foreground/70 transition-colors hover:text-foreground disabled:opacity-40"
              >
                {loadingMore ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                Más canciones
              </button>
            )}
          </>
        ) : personal ? (
          <EmptyState
            icon={<Sparkles className="size-5" />}
            title="Tu radio necesita gustos"
            text="Dale me gusta a unas cuantas canciones y vuelve: armamos una estación solo con lo que te gusta."
          />
        ) : (
          <EmptyState
            icon={<RadioIcon className="size-5" />}
            title="Esta estación no responde"
            text="Prueba con otra radio o pulsa «Otra tanda» en unos segundos."
          />
        )}
      </div>
    </div>
  );
}
