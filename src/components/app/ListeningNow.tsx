import { Pause, Play } from "lucide-react";
import { Cover } from "./Cover";
import { TrackMenu } from "./TrackMenu";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { formatTime, type Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

export function ListeningNow({ tracks, context }: { tracks: Track[]; context: string }) {
  const playing = usePlayer((state) => ({
    id: currentTrack(state)?.id,
    context: state.context,
    isPlaying: state.isPlaying,
  }));
  if (!tracks.length) return null;

  return (
    <div className="grid gap-x-8 px-2 md:grid-cols-3 md:px-5">
      {tracks.map((track, index) => {
        const active = playing.id === track.id && playing.context === context;
        return (
          <div
            key={`${track.id}-${index}`}
            className="group flex min-w-0 items-center gap-2.5 rounded-[6px] px-2 py-1 transition-colors hover:bg-foreground/[0.04]"
          >
            <button
              type="button"
              onClick={() =>
                active ? player().toggle() : player().playTracks(tracks, index, context)
              }
              aria-label={
                active && playing.isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`
              }
              className="relative size-10 shrink-0 overflow-hidden rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-headline md:size-9 md:rounded-[3px]"
            >
              <Cover src={track.coverUrl} alt={track.title} className="size-full rounded-[3px]" />
              <span
                className={cn(
                  "absolute inset-0 flex items-center justify-center rounded-[3px] bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100",
                  active && "opacity-100",
                )}
              >
                {active && playing.isPlaying ? (
                  <Pause className="size-3.5 fill-current" />
                ) : (
                  <Play className="size-3.5 translate-x-px fill-current" />
                )}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "truncate text-[12.5px] font-medium tracking-[-0.005em]",
                  active && "text-headline",
                )}
              >
                {track.title}
              </p>
              <p className="truncate text-[11px] text-foreground/42">{track.artists}</p>
            </div>
            <span className="shrink-0 text-[10.5px] tabular-nums text-foreground/38">
              {formatTime(track.durationMs)}
            </span>
            <TrackMenu track={track} className="size-9 shrink-0 text-foreground/38 md:size-7" />
          </div>
        );
      })}
    </div>
  );
}
