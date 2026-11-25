import { Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { player } from "@/lib/player/engine";
import { usePlayer } from "@/lib/player/store";
import { Scrubber } from "./Scrubber";
import { formatTime } from "@/lib/liner/model";
import { cn } from "@/lib/utils";

export function PlayPauseButton({ className, iconClass = "size-5" }: { className?: string; iconClass?: string }) {
  const { isPlaying, buffering } = usePlayer((s) => ({ isPlaying: s.isPlaying, buffering: s.buffering }));
  return (
    <button
      type="button"
      aria-label={isPlaying ? "Pausar" : "Reproducir"}
      onClick={(e) => { e.stopPropagation(); player().toggle(); }}
      className={cn("flex items-center justify-center rounded-full bg-foreground text-background transition-transform active:scale-90", className)}
    >
      {buffering && !isPlaying ? <Loader2 className={cn(iconClass, "animate-spin")} /> : isPlaying ? <Pause className={cn(iconClass, "fill-current")} /> : <Play className={cn(iconClass, "translate-x-[1px] fill-current")} />}
    </button>
  );
}

export function SkipButton({ dir, className, iconClass = "size-5" }: { dir: "prev" | "next"; className?: string; iconClass?: string }) {
  const Icon = dir === "prev" ? SkipBack : SkipForward;
  return (
    <button
      type="button"
      aria-label={dir === "prev" ? "Anterior" : "Siguiente"}
      onClick={(e) => { e.stopPropagation(); if (dir === "prev") player().previous(); else player().next(); }}
      className={cn("flex items-center justify-center rounded-full text-foreground transition-transform hover:bg-fill-hover active:scale-90", className)}
    >
      <Icon className={cn(iconClass, "fill-current")} />
    </button>
  );
}

export function ShuffleButton({ className }: { className?: string }) {
  const on = usePlayer((s) => s.shuffle);
  return (
    <button type="button" aria-label="Aleatorio" aria-pressed={on} onClick={() => player().toggleShuffle()} className={cn("relative flex size-9 items-center justify-center rounded-full hover:bg-fill-hover", on ? "text-accent" : "text-muted-foreground", className)}>
      <Shuffle className="size-[18px]" />
      {on && <span className="absolute bottom-0.5 size-1 rounded-full bg-accent" />}
    </button>
  );
}

export function RepeatButton({ className }: { className?: string }) {
  const mode = usePlayer((s) => s.repeat);
  const Icon = mode === "one" ? Repeat1 : Repeat;
  return (
    <button type="button" aria-label={mode === "off" ? "Repetir" : mode === "all" ? "Repetir todo" : "Repetir una"} aria-pressed={mode !== "off"} onClick={() => player().cycleRepeat()} className={cn("relative flex size-9 items-center justify-center rounded-full hover:bg-fill-hover", mode !== "off" ? "text-accent" : "text-muted-foreground", className)}>
      <Icon className="size-[18px]" />
      {mode !== "off" && <span className="absolute bottom-0.5 size-1 rounded-full bg-accent" />}
    </button>
  );
}

export function Timeline({ className, big }: { className?: string; big?: boolean }) {
  const { pos, dur } = usePlayer((s) => ({ pos: s.positionMs, dur: s.durationMs }));
  return (
    <div className={cn("flex w-full items-center gap-2.5", className)}>
      <span className={cn("w-10 text-right tabular-nums text-muted-foreground", big ? "text-[12px]" : "text-[11px]")}>{formatTime(pos)}</span>
      <Scrubber label="Progreso" value={pos} max={dur} onCommit={(v) => player().seek(v)} thick={!!big} />
      <span className={cn("w-10 tabular-nums text-muted-foreground", big ? "text-[12px]" : "text-[11px]")}>{formatTime(dur)}</span>
    </div>
  );
}

export function VolumeControl({ className }: { className?: string }) {
  const { volume, muted } = usePlayer((s) => ({ volume: s.volume, muted: s.muted }));
  const Icon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <button type="button" aria-label={muted ? "Activar sonido" : "Silenciar"} onClick={() => player().toggleMute()} className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
        <Icon className="size-[18px]" />
      </button>
      <Scrubber label="Volumen" value={muted ? 0 : volume} max={1} onCommit={(v) => player().setVolume(v)} className="w-24" />
    </div>
  );
}
