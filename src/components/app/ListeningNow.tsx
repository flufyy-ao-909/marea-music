import { Pause, Play } from "lucide-react";
import { Cover } from "./Cover";
import { TrackMenu } from "./TrackMenu";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { formatTime, type Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

export function ListeningNow({
  tracks,
  context,
}: {
  tracks: Track[];
  context: string;
}) {
  const playing = usePlayer((state) => ({
    id: currentTrack(state)?.id,
    context: state.context,
    isPlaying: state.isPlaying,
  }));
  if (!tracks.length) return null;

  return (
    <div className="grid gap-x-6 gap-y-0.5 px-3 md:grid-cols-2 md:px-6 xl:grid-cols-3">
      {tracks.map((track, index) => {
        const active = playing.id === track.id && playing.context === context;
        return (
          <div
            key={`${track.id}-${index}`}
            className="group flex min-w-0 items-center gap-3 rounded-[9px] px-2 py-1.5 transition-colors hover:bg-white/[0.045]"
          >
            <button
              type="button"
              onClick={() =>
                active
                  ? player().toggle()
                  : player().playTracks(tracks, index, context)
              }
              aria-label={
                active && playing.isPlaying
                  ? `Pausar ${track.title}`
                  : `Reproducir ${track.title}`
              }
              className="relative size-11 shrink-0 overflow-hidden rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-headline"
            >
              <Cover src={track.coverUrl} alt={track.title} className="size-full rounded-[6px]" />
              <span
                className={cn(
                  "absolute inset-0 flex items-center justify-center rounded-[6px] bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100",
                  active && "opacity-100",
                )}
              >
                {active && playing.isPlaying ? (
                  <Pause className="size-4 fill-current" />
                ) : (
                  <Play className="size-4 translate-x-px fill-current" />
                )}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "truncate text-[13.5px] font-semibold tracking-[-0.01em]",
                  active && "text-headline",
                )}
              >
                {track.title}
              </p>
              <p className="mt-0.5 truncate text-[12px] text-white/45">
                {track.artists}
              </p>
            </div>
            <span className="shrink-0 text-[11.5px] tabular-nums text-white/40">
              {formatTime(track.durationMs)}
            </span>
            <TrackMenu track={track} className="size-8 shrink-0 text-white/40" />
          </div>
        );
      })}
    </div>
  );
}
