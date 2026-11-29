import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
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

function StationCard({
  station,
  active,
  loading,
  onSelect,
}: {
  station: RadioStation;
  active: boolean;
  loading: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "group relative flex aspect-square flex-col justify-between overflow-hidden rounded-[14px] p-4 text-left transition-transform active:scale-[0.98]",
        active && "ring-2 ring-headline",
      )}
      style={{
        background: `linear-gradient(155deg, ${station.accent} 0%, color-mix(in oklab, ${station.accent} 32%, #11130d) 58%, #11130d 100%)`,
      }}
    >
      <span className="flex items-center justify-between">
        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80">
          {active ? "Suena" : "Radio"}
        </span>
        <span className="flex size-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm">
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Play className="size-3.5 translate-x-px fill-current" />
          )}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block truncate font-display text-[19px] font-semibold tracking-[-0.03em] text-[#101208] md:text-[22px]">
          {station.title}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-black/60">
          {station.description}
        </span>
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
      const more = await loadMoreTracks(station, tracks, blockedSet);
      setExtra((current) => [...current, ...more]);
    } finally {
      setLoadingMore(false);
    }
  }, [station, tracks, blockedSet, loadingMore]);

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
        <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-white/45 md:text-[14px]">
          Estaciones que siguen sonando solas. Elige una y Marea va encadenando canciones parecidas
          sin parar.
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
                ? "border-transparent bg-headline text-[#111308]"
                : "border-white/10 bg-white/[0.04] text-white/60 hover:text-white",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 px-5 sm:grid-cols-3 md:px-8 lg:grid-cols-4">
        {mood === "todo" && (
          <button
            type="button"
            onClick={() => (likedTracks.length ? start(PERSONAL_STATION_ID) : undefined)}
            aria-pressed={personal}
            disabled={!likedTracks.length}
            className={cn(
              "group relative flex aspect-square flex-col justify-between overflow-hidden rounded-[14px] border p-4 text-left transition-transform active:scale-[0.98]",
              personal
                ? "border-headline ring-2 ring-headline"
                : "border-white/10 hover:border-white/25",
              !likedTracks.length && "opacity-60",
            )}
          >
            <span className="flex items-center justify-between">
              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">
                Tu radio
              </span>
              <span className="flex size-8 items-center justify-center rounded-full bg-white/[0.08] text-white">
                <Sparkles className="size-4" />
              </span>
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[19px] font-semibold tracking-[-0.03em] md:text-[22px]">
                Para ti
              </span>
              <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-white/50">
                {likedTracks.length
                  ? `Nace de tus ${likedTracks.length} favoritos y de lo que suena parecido.`
                  : "Dale me gusta a unas canciones y esta estación se arma sola."}
              </span>
            </span>
          </button>
        )}

        {visibleStations.map((item) => {
          const isActive = item.id === active;
          const loading = isActive && (query.isPending || (query.isFetching && !tracks.length));
          return (
            <StationCard
              key={item.id}
              station={item}
              active={isActive}
              loading={loading}
              onSelect={() => start(item.id)}
            />
          );
        })}
      </div>

      {recent.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-1.5 px-5 md:px-8">
          <span className="text-[11px] uppercase tracking-[0.14em] text-white/30">Recientes</span>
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
                    : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white",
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/35">
                {personal ? "Hecha con tus favoritos" : "Estación"}
              </p>
              <h2 className="truncate font-display text-[24px] font-semibold tracking-[-0.04em] md:text-[28px]">
                {personal ? "Para ti" : (station?.title ?? "Radio")}
              </h2>
              <p className="mt-0.5 truncate text-[12px] text-white/40">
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
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-headline px-3.5 text-[12.5px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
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
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-white/[0.06] px-3 text-[12.5px] font-semibold text-white/80 transition-colors hover:bg-white/[0.1] disabled:opacity-40"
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
                className="flex items-center gap-3 rounded-[10px] bg-white/[0.02] p-2"
              >
                <div className="size-10 animate-pulse rounded-[7px] bg-white/[0.06]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/5 animate-pulse rounded-full bg-white/[0.07]" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-white/[0.05]" />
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
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.03] px-3.5 text-[12.5px] font-semibold text-white/70 transition-colors hover:text-white disabled:opacity-40"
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
