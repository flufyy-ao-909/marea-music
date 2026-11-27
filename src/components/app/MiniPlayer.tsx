import { useRef } from "react";
import { ListMusic, Maximize2, MicVocal, SlidersHorizontal } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { LikeButton } from "./LikeButton";
import {
  PlayPauseButton,
  RepeatButton,
  ShuffleButton,
  SkipButton,
  Timeline,
  VolumeControl,
} from "./PlayerControls";
import { currentTrack, setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const iconButton =
  "flex size-8 items-center justify-center rounded-[7px] text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white";

export function MiniPlayer() {
  const track = usePlayer((state) => currentTrack(state));
  const { pos, dur, error } = usePlayer((state) => ({
    pos: state.positionMs,
    dur: state.durationMs,
    error: state.error,
  }));
  const touchStart = useRef<number | null>(null);
  const t = useT();
  if (!track) return null;

  const open = () => setPlayerState({ fullscreen: true });
  const openLyrics = () => setPlayerState({ fullscreen: true, panel: "lyrics" });
  const progress = dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;

  return (
    <div className="pointer-events-auto border-t border-white/[0.07] bg-[#080908]/95 backdrop-blur-2xl">
      <div className="relative h-[2px] w-full bg-white/[0.055] md:hidden">
        <div
          className="h-full bg-headline transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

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
        className="grid h-[64px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 md:h-[78px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] md:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={open}
            aria-label={t("common.openPlayer")}
            className="relative size-[42px] shrink-0 overflow-hidden rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-headline md:size-[46px]"
          >
            <Cover src={track.coverUrl} alt={track.title} className="size-full rounded-[6px]" />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={open}
              className="block max-w-full truncate text-left text-[13px] font-medium leading-[1.35] text-white/90 outline-none hover:underline md:text-[13.5px]"
            >
              {track.title}
            </button>
            {error ? (
              <p className="truncate text-[11.5px] text-destructive">{error}</p>
            ) : (
              <ArtistLinks
                track={track}
                className="mt-0.5 block truncate text-[11.5px] text-white/45"
              />
            )}
          </div>
          <LikeButton
            track={track}
            className="ml-0.5 hidden size-8 shrink-0 md:flex"
            size="size-[17px]"
          />
        </div>

        <div className="hidden flex-col items-center gap-1.5 md:flex">
          <div className="flex items-center gap-1">
            <ShuffleButton className="size-8" />
            <SkipButton dir="prev" className="size-8" iconClass="size-[17px]" />
            <PlayPauseButton className="size-9" iconClass="size-4" />
            <SkipButton dir="next" className="size-8" iconClass="size-[17px]" />
            <RepeatButton className="size-8" />
          </div>
          <Timeline className="w-full max-w-[460px]" />
        </div>

        <div className="hidden items-center justify-end gap-0.5 md:flex">
          <button
            type="button"
            aria-label={t("common.equalizer")}
            onClick={() => setUi({ equalizerOpen: true })}
            className={iconButton}
          >
            <SlidersHorizontal className="size-[17px]" />
          </button>
          <button
            type="button"
            aria-label={t("common.lyrics")}
            onClick={openLyrics}
            className={iconButton}
          >
            <MicVocal className="size-[17px]" />
          </button>
          <VolumeControl className="hidden lg:flex" />
          <button
            type="button"
            aria-label={t("common.queue")}
            onClick={() => setPlayerState({ fullscreen: true, panel: "queue" })}
            className={iconButton}
          >
            <ListMusic className="size-[17px]" />
          </button>
          <button
            type="button"
            aria-label={t("common.fullscreen")}
            onClick={open}
            className={iconButton}
          >
            <Maximize2 className="size-[16px]" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 md:hidden">
          <LikeButton track={track} className="size-8" size="size-[17px]" />
          <PlayPauseButton className="size-9" iconClass="size-4" />
          <SkipButton dir="next" className="size-9" iconClass="size-[17px]" />
        </div>
      </div>
    </div>
  );
}
