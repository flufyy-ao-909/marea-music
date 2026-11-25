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

export function TrackList({ tracks, context, numbered, showAlbum = true, onRemove, className }: Props) {
  const playing = usePlayer((s) => ({ id: currentTrack(s)?.id, ctx: s.context, isPlaying: s.isPlaying }));
  return (
    <ol className={cn("rounded-[18px] border border-white/[0.05] bg-white/[0.025] p-1.5 backdrop-blur-md", className)}>
      {tracks.map((track, i) => {
        const active = playing.id === track.id && playing.ctx === context;
        return (
          <li key={`${track.playlistItemId ?? track.id}-${i}`}>
            <div
              role="button"
              tabIndex={0}
              aria-current={active ? "true" : undefined}
              onClick={() => (active ? player().toggle() : player().playTracks(tracks, i, context))}
              onKeyDown={(e) => { if (e.key === "Enter") player().playTracks(tracks, i, context); }}
              className={cn(
                "group relative grid h-[62px] cursor-pointer select-none grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[13px] px-2.5 outline-none transition-colors hover:bg-white/[0.055] focus-visible:bg-white/[0.055] md:h-16",
                showAlbum && "md:grid-cols-[auto_1.4fr_1fr_auto]",
                active && "bg-white/[0.065] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-3 left-0 w-[2px] rounded-full bg-accent" />}
              <div className="relative">
                {numbered ? (
                  <div className="flex size-11 items-center justify-center text-sm tabular-nums text-muted-foreground">
                    <span className={cn("group-hover:hidden", active && "hidden")}>{i + 1}</span>
                    <span className={cn("hidden text-foreground group-hover:block", active && "block")}>
                      {active && playing.isPlaying ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
                    </span>
                  </div>
                ) : (
                  <>
                    <Cover src={track.coverUrl} className="size-11 rounded-[8px]" />
                    <div className={cn("absolute inset-0 hidden items-center justify-center rounded-[8px] bg-black/45 group-hover:flex", active && "flex")}>
                      {active && playing.isPlaying ? <Pause className="size-4 fill-white text-white" /> : <Play className="size-4 fill-white text-white" />}
                    </div>
                  </>
                )}
              </div>
              <div className="min-w-0">
                                  <p className={cn("truncate text-[13.5px] font-semibold tracking-[-0.01em] md:text-[14px]", active && "text-accent")}>
                  {track.title}
                  {track.explicit && <span className="ml-1.5 rounded-[3px] bg-foreground/20 px-1 text-[9px] font-bold align-middle">E</span>}
                </p>
                <ArtistLinks track={track} className="block truncate text-[13px] text-muted-foreground" />
              </div>
              {showAlbum && (
                <p className="hidden truncate text-[13px] text-muted-foreground md:block">{track.album?.title ?? ""}</p>
              )}
              <div className="flex items-center gap-1">
                <LikeButton track={track} className="size-8 md:opacity-0 md:group-hover:opacity-100 md:aria-pressed:opacity-100" size="size-4" />
                <span className="hidden w-11 text-right text-[13px] tabular-nums text-muted-foreground sm:block">{formatTime(track.durationMs)}</span>
                <TrackMenu track={track} onRemove={onRemove ? () => onRemove(track) : undefined} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
