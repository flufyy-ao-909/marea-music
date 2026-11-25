import { ListMusic, Maximize2, SlidersHorizontal } from "lucide-react";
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
  if (!track) return null;
  const open = () => setPlayerState({ fullscreen: true });
  return (
    <div className="pointer-events-auto mx-2 mb-2 md:mx-3 md:mb-3">
      <div
        className="liner-glass relative overflow-hidden rounded-[16px] shadow-2xl md:rounded-[20px]"
        onClick={(e) => { if (window.matchMedia("(max-width: 767px)").matches && e.target === e.currentTarget) open(); }}
      >
        {/* mobile progress line */}
        <div className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-foreground/10 md:hidden">
          <div className="h-full bg-foreground" style={{ width: `${dur > 0 ? Math.min(100, (pos / dur) * 100) : 0}%` }} />
        </div>
        <div className="grid grid-cols-[1fr_auto] items-center gap-3 p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] md:px-3 md:py-2.5">
          <button type="button" onClick={open} className="flex min-w-0 items-center gap-3 text-left" aria-label="Abrir reproductor">
            <Cover src={track.coverUrl} className="size-11 rounded-[8px] md:size-14" />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold">{track.title}</p>
              {error ? <p className="truncate text-[12px] text-destructive">{error}</p> : <ArtistLinks track={track} className="block truncate text-[13px] text-muted-foreground" />}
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

          <div className="flex items-center justify-end gap-1">
            <LikeButton track={track} className="size-9" />
            <button type="button" aria-label="Ecualizador" onClick={() => setUi({ equalizerOpen: true })} className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground lg:flex">
              <SlidersHorizontal className="size-[18px]" />
            </button>
            <button type="button" aria-label="Cola" onClick={() => setPlayerState({ fullscreen: true, panel: "queue" })} className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground md:flex">
              <ListMusic className="size-[18px]" />
            </button>
            <VolumeControl className="hidden xl:flex" />
            <button type="button" aria-label="Pantalla completa" onClick={open} className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground md:flex">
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
