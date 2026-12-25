import { Pause, Play } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { BackgroundBadge } from "./BackgroundBadge";
import { LikeButton } from "./LikeButton";
import { TrackMenu } from "./TrackMenu";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { formatTime, type Track } from "@/lib/music/model";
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
                active ? player().toggle() : player().playTracks(tracks, index, context)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  player().playTracks(tracks, index, context);
                }
              }}
              className={cn(
                "group relative grid h-[56px] cursor-pointer select-none grid-cols-[auto_1fr_auto] items-center gap-2 rounded-[8px] px-2.5 outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] md:h-[50px] md:gap-2.5 md:rounded-[6px] md:px-2",
                showAlbum && "md:grid-cols-[auto_1.4fr_1fr_auto]",
                active && "bg-foreground/[0.05]",
              )}
            >
              <div className="relative">
                {numbered ? (
                  <div className="flex size-10 items-center justify-center text-[12px] tabular-nums text-foreground/38 md:size-9">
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
                      className="size-10 rounded-[5px] md:size-9 md:rounded-[3px]"
                    />
                    <div
                      className={cn(
                        "absolute inset-0 hidden items-center justify-center rounded-[5px] bg-black/45 text-white group-hover:flex md:rounded-[3px]",
                        active && "flex",
                      )}
                    >
                      {active && playing.isPlaying ? (
                        <Pause className="size-3.5 fill-current" />
                      ) : (
                        <Play className="size-3.5 translate-x-px fill-current" />
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate text-[13px] font-medium tracking-[-0.005em] md:text-[13px]",
                    active && "text-headline",
                  )}
                >
                  {track.title}
                  {track.explicit && (
                    <span className="ml-1.5 rounded-[3px] bg-foreground/10 px-1 align-middle text-[8px] font-bold text-foreground/60">
                      E
                    </span>
                  )}
                </p>
                <div className="flex min-w-0 items-center gap-1.5">
                  <ArtistLinks
                    track={track}
                    className="min-w-0 truncate text-[11px] text-foreground/42"
                  />
                  <BackgroundBadge track={track} />
                </div>
              </div>
              {showAlbum && (
                <p className="hidden truncate text-[11.5px] text-foreground/38 md:block">
                  {track.album?.title ?? ""}
                </p>
              )}
              <div className="flex items-center gap-0.5">
                <LikeButton
                  track={track}
                  className="size-9 md:size-7 md:opacity-0 md:group-hover:opacity-100 md:aria-pressed:opacity-100"
                  size="size-4 md:size-3.5"
                />
                <span className="w-9 text-right text-[11px] tabular-nums text-foreground/38">
                  {formatTime(track.durationMs)}
                </span>
                <TrackMenu
                  track={track}
                  onRemove={onRemove ? () => onRemove(track) : undefined}
                  className="size-9 text-foreground/35 md:size-7"
                />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
