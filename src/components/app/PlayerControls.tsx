import {
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { player } from "@/lib/player/engine";
import { usePlayer } from "@/lib/player/store";
import { Scrubber } from "./Scrubber";
import { formatTime } from "@/lib/music/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function PlayPauseButton({
  className,
  iconClass = "size-5",
}: {
  className?: string;
  iconClass?: string;
}) {
  const { isPlaying, buffering } = usePlayer((state) => ({
    isPlaying: state.isPlaying,
    buffering: state.buffering,
  }));
  const t = useT();
  return (
    <button
      type="button"
      aria-label={isPlaying ? t("common.pause") : t("common.play")}
      onClick={(event) => {
        event.stopPropagation();
        player().toggle();
      }}
      className={cn(
        "flex items-center justify-center rounded-full bg-headline text-background shadow-[0_10px_28px_-10px_rgba(0,0,0,0.85)] ring-1 ring-foreground/25 transition duration-200 hover:brightness-105 active:scale-95",
        className,
      )}
    >
      {buffering && !isPlaying ? (
        <Loader2 className={cn(iconClass, "animate-spin")} />
      ) : isPlaying ? (
        <Pause className={cn(iconClass, "fill-current")} />
      ) : (
        <Play className={cn(iconClass, "translate-x-px fill-current")} />
      )}
    </button>
  );
}

export function SkipButton({
  dir,
  className,
  iconClass = "size-5",
}: {
  dir: "prev" | "next";
  className?: string;
  iconClass?: string;
}) {
  const Icon = dir === "prev" ? SkipBack : SkipForward;
  const t = useT();
  return (
    <button
      type="button"
      aria-label={dir === "prev" ? t("common.prev") : t("common.next")}
      onClick={(event) => {
        event.stopPropagation();
        if (dir === "prev") player().previous();
        else player().next();
      }}
      className={cn(
        "flex items-center justify-center rounded-full text-foreground/70 transition duration-200 hover:bg-foreground/[0.1] hover:text-foreground active:scale-95",
        className,
      )}
    >
      <Icon className={cn(iconClass, "fill-current")} />
    </button>
  );
}

export function ShuffleButton({ className }: { className?: string }) {
  const on = usePlayer((state) => state.shuffle);
  const t = useT();
  return (
    <button
      type="button"
      aria-label={t("common.shuffle")}
      aria-pressed={on}
      onClick={() => player().toggleShuffle()}
      className={cn(
        "relative flex size-8 items-center justify-center rounded-full transition-colors hover:bg-foreground/[0.06]",
        on ? "text-headline" : "text-foreground/38",
        className,
      )}
    >
      <Shuffle className="size-[16px]" />
      {on && <span className="absolute bottom-1 size-0.5 rounded-full bg-headline" />}
    </button>
  );
}

export function RepeatButton({ className }: { className?: string }) {
  const mode = usePlayer((state) => state.repeat);
  const Icon = mode === "one" ? Repeat1 : Repeat;
  const t = useT();
  return (
    <button
      type="button"
      aria-label={
        mode === "off"
          ? t("common.repeat")
          : mode === "all"
            ? t("common.repeatAll")
            : t("common.repeatOne")
      }
      aria-pressed={mode !== "off"}
      onClick={() => player().cycleRepeat()}
      className={cn(
        "relative flex size-8 items-center justify-center rounded-full transition-colors hover:bg-foreground/[0.06]",
        mode !== "off" ? "text-headline" : "text-foreground/38",
        className,
      )}
    >
      <Icon className="size-[16px]" />
      {mode !== "off" && <span className="absolute bottom-1 size-0.5 rounded-full bg-headline" />}
    </button>
  );
}

export function Timeline({ className, big }: { className?: string; big?: boolean }) {
  const { pos, dur } = usePlayer((state) => ({
    pos: state.positionMs,
    dur: state.durationMs,
  }));
  const t = useT();
  return (
    <div className={cn("flex w-full items-center gap-2.5", className)}>
      <span
        className={cn(
          "w-9 text-right tabular-nums text-foreground/32",
          big ? "text-[12px]" : "text-[10px]",
        )}
      >
        {formatTime(pos)}
      </span>
      <Scrubber
        label={t("common.progress")}
        value={pos}
        max={dur}
        onCommit={(value) => player().seek(value)}
        thick={!!big}
      />
      <span className={cn("w-9 tabular-nums text-foreground/32", big ? "text-[12px]" : "text-[10px]")}>
        {formatTime(dur)}
      </span>
    </div>
  );
}

export function VolumeControl({ className }: { className?: string }) {
  const { volume, muted } = usePlayer((state) => ({
    volume: state.volume,
    muted: state.muted,
  }));
  const Icon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const t = useT();
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <button
        type="button"
        aria-label={muted ? t("common.unmute") : t("common.mute")}
        onClick={() => player().toggleMute()}
        className="flex size-7 items-center justify-center rounded-[6px] text-foreground/40 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <Icon className="size-4" />
      </button>
      <Scrubber
        label={t("common.volume")}
        value={muted ? 0 : volume}
        max={1}
        onCommit={(value) => player().setVolume(value)}
        className="w-20"
      />
    </div>
  );
}
