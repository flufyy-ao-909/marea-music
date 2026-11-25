import { useRef } from "react";
import { ListMusic, Maximize2, MicVocal, SlidersHorizontal } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { LikeButton } from "./LikeButton";
import { PlayPauseButton, RepeatButton, ShuffleButton, SkipButton, Timeline, VolumeControl } from "./PlayerControls";
import { currentTrack, setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

export function MiniPlayer() {
  const track = usePlayer((s) => currentTrack(s));
  const { pos, dur, error } = usePlayer((s) => ({ pos: s.positionMs, dur: s.durationMs, error: s.error }));
  const touchStart = useRef<number | null>(null);
  if (!track) return null;

  const open = () => setPlayerState({ fullscreen: true });
  const openLyrics = () => setPlayerState({ fullscreen: true, panel: "lyrics" });
  const progress = dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;

  return (
    <div className="pointer-events-auto mx-2 mb-1.5 md:mx-3 md:mb-3">
      <div
        onTouchStart={(event) => {
          touchStart.current = event.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (start === null) return;
          const end = event.changedTouches[0]?.clientY ?? start;
          if (start - end > 45) open();
        }}
        className="liner-glass relative overflow-hidden rounded-[18px] border-white/[0.08] shadow-[0_18px_45px_-18px_rgba(0,0,0,0.9)] md:rounded-[20px]"
      >
        {track.coverUrl && (
          <img aria-hidden src={track.coverUrl} alt="" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-[0.13] blur-2xl" />
        )}
        <div className="absolute inset-x-0 top-0 h-[2px] bg-white/10 md:hidden">
          <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>

        <div className="relative grid grid-cols-[1fr_auto] items-center gap-2 p-2 pt-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] md:px-3 md:py-2.5 md:pt-2.5">
          <button type="button" onClick={open} className="flex min-w-0 items-center gap-3 text-left outline-none" aria-label="Abrir reproductor">
            <div className="relative">
              <Cover src={track.coverUrl} className="size-11 rounded-[9px] shadow-lg md:size-[52px]" />
              <span className="absolute -inset-1 -z-10 rounded-[12px] bg-accent/20 blur-md" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold tracking-[-0.01em]">{track.title}</p>
              {error ? (
                <p className="truncate text-[12px] text-destructive">{error}</p>
              ) : (
                <ArtistLinks track={track} className="block truncate text-[12px] text-muted-foreground" />
              )}
            </div>
          </button>

          <div className="hidden flex-col items-center gap-1 md:flex">
            <div className="flex items-center gap-2">
              <ShuffleButton />
              <SkipButton dir="prev" className="size-9" />
              <PlayPauseButton className="size-10" />
              <SkipButton dir="next" className="size-9" />
              <RepeatButton />
            </div>
            <Timeline className="max-w-xl" />
          </div>

          <div className="flex items-center justify-end gap-0.5">
            <LikeButton track={track} className="size-9" size="size-[17px]" />
            <button
              type="button"
              aria-label="Letra"
              onClick={openLyrics}
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground md:hidden"
            >
              <MicVocal className="size-[18px]" />
            </button>
            <button
              type="button"
              aria-label="Ecualizador"
              onClick={() => setUi({ equalizerOpen: true })}
              className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground lg:flex"
            >
              <SlidersHorizontal className="size-[18px]" />
            </button>
            <button
              type="button"
              aria-label="Cola"
              onClick={() => setPlayerState({ fullscreen: true, panel: "queue" })}
              className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground md:flex"
            >
              <ListMusic className="size-[18px]" />
            </button>
            <VolumeControl className="hidden xl:flex" />
            <button
              type="button"
              aria-label="Pantalla completa"
              onClick={open}
              className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground md:flex"
            >
              <Maximize2 className="size-[17px]" />
            </button>
            <PlayPauseButton className={cn("size-10 md:hidden")} />
            <SkipButton dir="next" className="size-10 md:hidden" />
          </div>
        </div>
      </div>
    </div>
  );
}
