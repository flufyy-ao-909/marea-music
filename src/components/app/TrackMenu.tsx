import { Link } from "@tanstack/react-router";
import {
  Disc3,
  ListEnd,
  ListPlus,
  ListStart,
  MoreHorizontal,
  Radio,
  ThumbsDown,
  Trash2,
  User,
} from "lucide-react";
import { useIsDisliked, useToggleDislike } from "@/lib/library/queries";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { player } from "@/lib/player/engine";
import { setUi } from "@/lib/ui-state";
import type { Track } from "@/lib/music/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function TrackMenu({
  track,
  onRemove,
  className,
}: {
  track: Track;
  onRemove?: (() => void) | undefined;
  className?: string;
}) {
  const t = useT();
  const artist = track.artistList?.find((a) => a.id && a.id !== "unknown");
  const disliked = useIsDisliked(track.id);
  const dislike = useToggleDislike();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("common.more", { name: track.title })}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-fill-hover hover:text-foreground",
          className,
        )}
      >
        <MoreHorizontal className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 rounded-[11px] border-border bg-popover/95 backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DropdownMenuItem onSelect={() => player().playNext(track)}>
          <ListStart /> {t("menu.playNext")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => player().addToQueue(track)}>
          <ListEnd /> {t("menu.addQueue")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void player().startRadio(track)}>
          <Radio /> {t("menu.radio")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setUi({ addToPlaylist: track })}>
          <ListPlus /> {t("menu.addToPlaylist")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => dislike.mutate({ track, disliked })}>
          <ThumbsDown className={disliked ? "fill-current" : undefined} />
          {disliked ? t("menu.undislike") : t("menu.dislike")}
        </DropdownMenuItem>
        {(artist || track.album?.id) && <DropdownMenuSeparator />}
        {artist?.id && (
          <DropdownMenuItem asChild>
            <Link to="/artist/$id" params={{ id: artist.id }}>
              <User /> {t("menu.goArtist")}
            </Link>
          </DropdownMenuItem>
        )}
        {track.album?.id && (
          <DropdownMenuItem asChild>
            <Link to="/album/$id" params={{ id: track.album.id }}>
              <Disc3 /> {t("menu.goAlbum")}
            </Link>
          </DropdownMenuItem>
        )}
        {onRemove && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onRemove}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 /> {t("common.remove")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
