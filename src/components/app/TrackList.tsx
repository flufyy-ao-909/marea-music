import { Pause, Play } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { LikeButton } from "./LikeButton";
import { TrackMenu } from "./TrackMenu";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { formatTime, type Track } from "@/lib/liner/model";
import { cn } from "@/lib/utils";

interface Props {
  tracks: Track[];
  context: string;
  numbered?: boolean;
  showAlbum?: boolean;
  onRemove?: (track: Track) => void;
  className?: string;
}

export function TrackList({
  tracks,
  context,
  numbered,
  showAlbum = true,
  onRemove,
  className,
}: Props) {
  const playing = usePlayer((state) => ({
    id: currentTrack(state)?.id,
    ctx: state.context,
    isPlaying: state.isPlaying,
  }));

  return (
    <ol className={cn("space-y-px", className)}>
      {tracks.map((track, index) => {
        const active = playing.id === track.id && playing.ctx === context;
        return (
          <li key={`${track.playlistItemId ?? track.id}-${index}`}>
            <div
              role="button"
              tabIndex={0}
              aria-current={active ? "true" : undefined}
              onClick={() =>
                active
                  ? player().toggle()
                  : player().playTracks(tracks, index, context)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  player().playTracks(tracks, index, context);
                }
              }}
              className={cn(
                "group relative grid h-[58px] cursor-pointer select-none grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[8px] px-2.5 outline-none transition-colors hover:bg-white/[0.045] focus-visible:bg-white/[0.045] md:h-[60px]",
                showAlbum && "md:grid-cols-[auto_1.4fr_1fr_auto]",
                active && "bg-white/[0.05]",
              )}
            >
              <div className="relative">
                {numbered ? (
                  <div className="flex size-10 items-center justify-center text-[13px] tabular-nums text-white/40">
                    <span className={cn("group-hover:hidden", active && "hidden")}>
                      {index + 1}
                    </span>
                    <span
                      className={cn(
                        "hidden text-white group-hover:block",
                        active && "block text-headline",
                      )}
                    >
                      {active && playing.isPlaying ? (
                        <Pause className="size-4 fill-current" />
                      ) : (
                        <Play className="size-4 fill-current" />
                      )}
                    </span>
                  </div>
                ) : (
                  <>
                    <Cover
                      src={track.coverUrl}
                      alt={track.title}
                      className="size-10 rounded-[6px]"
                    />
                    <div
                      className={cn(
                        "absolute inset-0 hidden items-center justify-center rounded-[6px] bg-black/45 text-white group-hover:flex",
                        active && "flex",
                      )}
                    >
                      {active && playing.isPlaying ? (
                        <Pause className="size-4 fill-current" />
                      ) : (
                        <Play className="size-4 translate-x-px fill-current" />
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate text-[13.5px] font-semibold tracking-[-0.01em] md:text-[14px]",
                    active && "text-headline",
                  )}
                >
                  {track.title}
                  {track.explicit && (
                    <span className="ml-1.5 rounded-[3px] bg-white/10 px-1 align-middle text-[8px] font-bold text-white/60">
                      E
                    </span>
                  )}
                </p>
                <ArtistLinks
                  track={track}
                  className="block truncate text-[12px] text-white/45"
                />
              </div>
              {showAlbum && (
                <p className="hidden truncate text-[12.5px] text-white/40 md:block">
                  {track.album?.title ?? ""}
                </p>
              )}
              <div className="flex items-center gap-0.5">
                <LikeButton
                  track={track}
                  className="size-8 md:opacity-0 md:group-hover:opacity-100 md:aria-pressed:opacity-100"
                  size="size-4"
                />
                <span className="w-10 text-right text-[11.5px] tabular-nums text-white/40">
                  {formatTime(track.durationMs)}
                </span>
                <TrackMenu
                  track={track}
                  onRemove={onRemove ? () => onRemove(track) : undefined}
                  className="size-8 text-white/35"
                />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
