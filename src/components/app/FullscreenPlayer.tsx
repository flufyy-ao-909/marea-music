import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ListMusic, MicVocal, SlidersHorizontal, X } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { LikeButton } from "./LikeButton";
import { TrackMenu } from "./TrackMenu";
import { PlayPauseButton, RepeatButton, ShuffleButton, SkipButton, Timeline, VolumeControl } from "./PlayerControls";
import { player } from "@/lib/player/engine";
import { currentTrack, setPlayerState, usePlayer } from "@/lib/player/store";
import { activeLine, parseLyrics } from "@/lib/player/lyrics";
import { liner } from "@/lib/liner/endpoints";
import { largeCover, type Track } from "@/lib/liner/model";
import { setUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

function Lyrics({ track }: { track: Track }) {
  const pos = usePlayer((s) => s.positionMs);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["lyrics", track.id],
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const artist = track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "";
      const res = await liner.lyrics(track.title, artist, track.durationMs);
      return parseLyrics(res.candidate.lyrics.format, res.candidate.lyrics.content);
    },
  });
  const lines = data ?? [];
  const idx = activeLine(lines, pos);
  const synced = lines.some((l) => l.timeMs !== null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-line="${idx}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [idx]);
  if (isLoading) return <p className="p-6 text-muted-foreground">Buscando la letra…</p>;
  if (isError || !lines.length) return <p className="p-6 text-muted-foreground">No hay letra para esta canción.</p>;
  return (
    <div ref={box} className="no-scrollbar h-full overflow-y-auto px-2 py-[30vh] md:py-[20vh]">
      {lines.map((l, i) => (
        <p
          key={i}
          data-line={i}
          onClick={() => { if (l.timeMs !== null) player().seek(l.timeMs); }}
          className={cn(
            "my-3 text-[24px] font-bold leading-snug tracking-tight transition-all duration-300 md:text-[30px]",
            synced ? (i === idx ? "text-foreground" : "text-foreground/30 hover:text-foreground/60") : "text-foreground/90",
            l.timeMs !== null && "cursor-pointer",
            !l.text && "h-4",
          )}
        >
          {l.text}
        </p>
      ))}
    </div>
  );
}

function Queue() {
  const { queue, index } = usePlayer((s) => ({ queue: s.queue, index: s.index }));
  const upcoming = queue.slice(index + 1);
  const now = queue[index];
  return (
    <div className="no-scrollbar h-full overflow-y-auto pb-8">
      {now && (
        <>
          <p className="px-2 pb-2 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">Sonando ahora</p>
          <QueueRow track={now} active onClick={() => player().toggle()} />
        </>
      )}
      <p className="px-2 pb-2 pt-5 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">A continuación</p>
      {!upcoming.length && <p className="px-2 text-[14px] text-muted-foreground">La cola está vacía. Con reproducción automática seguirá con canciones parecidas.</p>}
      {upcoming.map((t, i) => (
        <QueueRow key={`${t.id}-${i}`} track={t} onClick={() => player().jumpTo(index + 1 + i)} onRemove={() => player().removeFromQueue(index + 1 + i)} />
      ))}
    </div>
  );
}

function QueueRow({ track, active, onClick, onRemove }: { track: Track; active?: boolean; onClick: () => void; onRemove?: () => void }) {
  return (
    <div role="button" tabIndex={0} onClick={onClick} className="group flex items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-fill-hover">
      <Cover src={track.coverUrl} className="size-11 rounded-[8px]" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[14px] font-medium", active && "text-accent")}>{track.title}</p>
        <p className="truncate text-[13px] text-muted-foreground">{track.artists}</p>
      </div>
      {onRemove && (
        <button type="button" aria-label="Quitar de la cola" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="flex size-8 items-center justify-center rounded-full text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 max-md:opacity-100">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function FullscreenPlayer() {
  const open = usePlayer((s) => s.fullscreen);
  const panel = usePlayer((s) => s.panel);
  const source = usePlayer((s) => s.source);
  const error = usePlayer((s) => s.error);
  const track = usePlayer((s) => currentTrack(s));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPlayerState({ fullscreen: false }); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !track) return null;
  const big = largeCover(track.coverUrl);
  const toggle = (p: "queue" | "lyrics") => setPlayerState({ panel: panel === p ? null : p });

  return (
    <div role="dialog" aria-modal="true" aria-label="Reproductor" className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div aria-hidden className="absolute inset-0">
        <img src={big} alt="" className="absolute inset-0 size-full scale-150 object-cover opacity-70 blur-[90px] saturate-150 animate-drift" />
        <div className="absolute inset-0 bg-black/45" />
      </div>

      <div className="relative flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] md:px-6 md:pt-5">
        <button type="button" aria-label="Cerrar reproductor" onClick={() => setPlayerState({ fullscreen: false })} className="flex size-10 items-center justify-center rounded-full bg-fill hover:bg-fill-hover">
          <ChevronDown className="size-5" />
        </button>
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {source === "youtube" ? "Desde YouTube" : source === "liner" ? "Audio de Liner" : "Cargando"}
          </p>
        </div>
        <TrackMenu track={track} className="size-10 bg-fill" />
      </div>

      <div className={cn("relative mx-auto grid w-full max-w-6xl flex-1 gap-8 overflow-hidden px-6 pb-4 md:px-10", panel ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "")}>
        <div className={cn("flex min-h-0 flex-col items-center justify-center", panel && "max-md:hidden")}>
          <Cover src={big} className={cn("aspect-square w-full max-w-[min(78vw,46vh)] rounded-[16px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] md:max-w-[min(440px,48vh)]")} />
        </div>
        {panel && (
          <div className="min-h-0 pt-4 md:pt-10">
            {panel === "lyrics" ? <Lyrics track={track} /> : <Queue />}
          </div>
        )}
      </div>

      <div className="relative mx-auto w-full max-w-2xl px-6 pb-[max(env(safe-area-inset-bottom),20px)] md:pb-8">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[22px] font-bold tracking-tight md:text-[26px]">{track.title}</h2>
            <ArtistLinks track={track} className="block truncate text-[16px] text-muted-foreground" />
          </div>
          <LikeButton track={track} className="size-11 bg-fill" size="size-5" />
        </div>
        {error && <p className="mt-2 text-[13px] text-destructive">{error}</p>}
        <Timeline big className="mt-4" />
        <div className="mt-3 flex items-center justify-between">
          <ShuffleButton className="size-11" />
          <div className="flex items-center gap-4">
            <SkipButton dir="prev" className="size-14" iconClass="size-7" />
            <PlayPauseButton className="size-[72px]" iconClass="size-8" />
            <SkipButton dir="next" className="size-14" iconClass="size-7" />
          </div>
          <RepeatButton className="size-11" />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <VolumeControl className="max-md:hidden" />
          <div className="flex flex-1 items-center justify-around md:flex-none md:gap-2">
            <button type="button" aria-label="Letra" aria-pressed={panel === "lyrics"} onClick={() => toggle("lyrics")} className={cn("flex size-11 items-center justify-center rounded-full hover:bg-fill-hover", panel === "lyrics" ? "bg-fill text-foreground" : "text-muted-foreground")}>
              <MicVocal className="size-5" />
            </button>
            <button type="button" aria-label="Ecualizador" onClick={() => setUi({ equalizerOpen: true })} className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-fill-hover hover:text-foreground">
              <SlidersHorizontal className="size-5" />
            </button>
            <button type="button" aria-label="Cola" aria-pressed={panel === "queue"} onClick={() => toggle("queue")} className={cn("flex size-11 items-center justify-center rounded-full hover:bg-fill-hover", panel === "queue" ? "bg-fill text-foreground" : "text-muted-foreground")}>
              <ListMusic className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
