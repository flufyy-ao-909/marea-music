import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Play, Radio as RadioIcon, RefreshCw } from "lucide-react";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState } from "@/components/app/Status";
import { pageHead } from "@/lib/head";
import { RADIO_STATIONS, useRadioStation } from "@/lib/music/radio";
import { player } from "@/lib/player/engine";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/radio")({
  head: pageHead("Radios"),
  component: Radio,
});

function Radio() {
  const [active, setActive] = useState<string>(RADIO_STATIONS[0]?.id ?? "");
  const station = RADIO_STATIONS.find((item) => item.id === active) ?? RADIO_STATIONS[0];
  const query = useRadioStation(active || null);
  const data = query.data;
  const tracks = useMemo(() => data ?? [], [data]);
  const played = useRef<string | null>(null);
  useBackdrop(tracks[0]?.coverUrl);

  // Play as soon as the station resolves, but only once per selection.
  useEffect(() => {
    if (!active || !tracks.length || played.current === active) return;
    played.current = active;
    player().playTracks(tracks, 0, `radio:${active}`);
  }, [active, tracks]);

  const start = (id: string) => {
    if (id === active) {
      if (tracks.length) {
        played.current = id;
        player().playTracks(tracks, 0, `radio:${id}`);
      }
      return;
    }
    played.current = null;
    setActive(id);
  };

  const shuffleStation = () => {
    played.current = null;
    void query.refetch().then((result) => {
      const next = result.data;
      if (next?.length) {
        played.current = active;
        player().playTracks(next, 0, `radio:${active}`);
      }
    });
  };

  return (
    <div className="pb-8">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="flex items-center gap-2.5 font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          <RadioIcon className="size-7 md:size-9" /> Radios
        </h1>
        <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-white/45 md:text-[14px]">
          Estaciones que siguen sonando solas. Elige una y Marea va encadenando canciones parecidas.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 px-5 sm:grid-cols-3 md:px-8 lg:grid-cols-4">
        {RADIO_STATIONS.map((item) => {
          const isActive = item.id === active;
          const loading = isActive && (query.isPending || (query.isFetching && !tracks.length));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => start(item.id)}
              aria-pressed={isActive}
              className={cn(
                "group relative flex aspect-square flex-col justify-between overflow-hidden rounded-[14px] p-4 text-left transition-transform active:scale-[0.98]",
                isActive && "ring-2 ring-headline",
              )}
              style={{
                background: `linear-gradient(155deg, ${item.accent} 0%, color-mix(in oklab, ${item.accent} 32%, #11130d) 58%, #11130d 100%)`,
              }}
            >
              <span className="flex items-center justify-between">
                <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80">
                  {isActive ? "Suena" : "Radio"}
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
                  {item.title}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-black/60">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {station && (
        <div className="mt-9 px-5 md:px-8">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/35">
                Estación
              </p>
              <h2 className="truncate font-display text-[24px] font-semibold tracking-[-0.04em] md:text-[28px]">
                {station.title}
              </h2>
            </div>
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

          {query.isPending ? (
            <p className="flex items-center gap-2 text-[13px] text-white/40">
              <Loader2 className="size-4 animate-spin" /> Buscando canciones…
            </p>
          ) : tracks.length ? (
            <TrackList tracks={tracks} context={`radio:${station.id}`} />
          ) : (
            <EmptyState
              icon={<RadioIcon className="size-5" />}
              title="Esta estación no responde"
              text="Prueba con otra radio o vuelve a intentarlo en unos segundos."
            />
          )}
        </div>
      )}
    </div>
  );
}
