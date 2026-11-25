import { useEffect, useRef } from "react";
import { ChevronDown, ListMusic, MicVocal, SlidersHorizontal, X } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { LikeButton } from "./LikeButton";
import { TrackMenu } from "./TrackMenu";
import { LyricsView } from "./Lyrics";
import { PlayPauseButton, RepeatButton, ShuffleButton, SkipButton, Timeline, VolumeControl } from "./PlayerControls";
import { player } from "@/lib/player/engine";
import { currentTrack, setPlayerState, usePlayer } from "@/lib/player/store";
import { largeCover, type Track } from "@/lib/liner/model";
import { setUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

function Queue() {
  const { queue, index: currentIndex } = usePlayer((s) => ({ queue: s.queue, index: s.index }));
  const upcoming = queue.slice(currentIndex + 1);
  const now = queue[currentIndex];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-2 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
        <ListMusic className="size-3.5" /> Cola
      </div>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-6">
        {now && (
          <>
            <p className="px-2 pb-2 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">Sonando ahora</p>
            <QueueRow track={now} active onClick={() => player().toggle()} />
          </>
        )}
        <p className="px-2 pb-2 pt-5 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">A continuación</p>
        {!upcoming.length && (
          <p className="px-2 text-[14px] leading-relaxed text-muted-foreground">
            La cola está vacía. Con reproducción automática seguirá con canciones parecidas.
          </p>
        )}
        {upcoming.map((track, index) => (
          <QueueRow
            key={`${track.id}-${index}`}
            track={track}
            onClick={() => player().jumpTo(currentIndex + 1 + index)}
            onRemove={() => player().removeFromQueue(currentIndex + 1 + index)}
          />
        ))}
      </div>
    </div>
  );
}

function QueueRow({
  track,
  active,
  onClick,
  onRemove,
}: {
  track: Track;
  active?: boolean;
  onClick: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="group flex items-center gap-1 rounded-[12px] pr-1 transition-colors hover:bg-fill-hover">
      <button
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 py-2 text-left outline-none focus-visible:bg-fill-hover"
      >
        <Cover src={track.coverUrl} className="size-11 rounded-[8px]" />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[14px] font-medium", active && "text-accent")}>{track.title}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{track.artists}</span>
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label="Quitar de la cola"
          onClick={onRemove}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 max-md:opacity-100"
        >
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
  const touchStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlayerState({ fullscreen: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open]);

  if (!open || !track) return null;
  const big = largeCover(track.coverUrl);
  const toggle = (next: "queue" | "lyrics") => setPlayerState({ panel: panel === next ? null : next });

  const onTouchStart = (event: React.TouchEvent) => {
    touchStart.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (start === null) return;
    const end = event.changedTouches[0]?.clientY ?? start;
    if (end - start > 80) setPlayerState({ fullscreen: false });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reproductor"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background animate-in fade-in duration-300"
    >
      <div aria-hidden className="absolute inset-0">
        <img src={big} alt="" className="absolute inset-0 size-full scale-150 object-cover opacity-60 blur-[100px] saturate-150 animate-drift" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-background/50 to-background" />
        <div className="absolute inset-0 liner-backdrop opacity-40" />
      </div>

      <header
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ paddingTop: "max(env(safe-area-inset-top), 12px)" }}
        className="relative flex shrink-0 items-start justify-between px-4 md:px-8 md:pt-5"
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Cerrar reproductor"
          onClick={() => setPlayerState({ fullscreen: false })}
          className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-black/20 backdrop-blur-xl transition-colors hover:bg-white/10"
        >
          <ChevronDown className="size-5" />
        </button>
        <div className="pointer-events-none text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {source === "youtube" ? "Desde YouTube" : source === "liner" ? "Audio de Liner" : "Cargando"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground/50">Liner</p>
        </div>
        <TrackMenu track={track} className="size-10 border border-white/10 bg-black/20 backdrop-blur-xl" />
      </header>

      <div
        className={cn(
          "relative mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 pb-2 pt-4 md:grid md:gap-10 md:px-10",
          panel ? "md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]" : "md:place-items-center",
        )}
      >
        <div className={cn("flex min-h-0 flex-col items-center justify-center", panel && "max-md:hidden")}>
          <Cover
            src={big}
            className="aspect-square w-full max-w-[min(70vw,34vh)] rounded-[18px] shadow-[0_30px_90px_-25px_rgba(0,0,0,0.85)] md:max-w-[min(390px,42vh)]"
          />
          <div className="mt-5 flex w-full max-w-[390px] items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[20px] font-bold tracking-[-0.02em] md:text-[23px]">{track.title}</h2>
              <ArtistLinks track={track} className="mt-0.5 block truncate text-[14px] text-muted-foreground md:text-[15px]" />
            </div>
            <LikeButton track={track} className="size-10 shrink-0 border border-white/10 bg-black/20 backdrop-blur-xl" size="size-[18px]" />
          </div>
        </div>

        {panel && (
          <div className="min-h-0 flex-1 md:py-2">
            {panel === "lyrics" ? <LyricsView track={track} /> : <Queue />}
          </div>
        )}
      </div>

      <div
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
        className="relative mx-auto w-full max-w-[580px] shrink-0 px-5 pt-2 md:pb-7"
      >
        {panel && (
          <div className="mb-3 flex items-center gap-3 md:hidden">
            <Cover src={track.coverUrl} className="size-10 rounded-[8px]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{track.title}</p>
              <p className="truncate text-[12px] text-muted-foreground">{track.artists}</p>
            </div>
            <LikeButton track={track} className="size-9" size="size-4" />
          </div>
        )}
        {error && <p className="mb-2 text-[13px] text-destructive">{error}</p>}
        <Timeline big />
        <div className="mt-3 flex items-center justify-between">
          <ShuffleButton className="size-11" />
          <div className="flex items-center gap-4">
            <SkipButton dir="prev" className="size-14" iconClass="size-7" />
            <PlayPauseButton className="size-[70px]" iconClass="size-8" />
            <SkipButton dir="next" className="size-14" iconClass="size-7" />
          </div>
          <RepeatButton className="size-11" />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <VolumeControl className="max-md:hidden" />
          <div className="flex flex-1 items-center justify-around md:flex-none md:gap-2">
            <button
              type="button"
              aria-label="Letra"
              aria-pressed={panel === "lyrics"}
              onClick={() => toggle("lyrics")}
              className={cn(
                "flex size-11 items-center justify-center rounded-full transition-colors hover:bg-fill-hover",
                panel === "lyrics" ? "bg-fill text-foreground" : "text-muted-foreground",
              )}
            >
              <MicVocal className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Ecualizador"
              onClick={() => setUi({ equalizerOpen: true })}
              className="flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground"
            >
              <SlidersHorizontal className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Cola"
              aria-pressed={panel === "queue"}
              onClick={() => toggle("queue")}
              className={cn(
                "flex size-11 items-center justify-center rounded-full transition-colors hover:bg-fill-hover",
                panel === "queue" ? "bg-fill text-foreground" : "text-muted-foreground",
              )}
            >
              <ListMusic className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
