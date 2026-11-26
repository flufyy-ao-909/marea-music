import { Heart } from "lucide-react";
import { useIsLiked, useToggleLike } from "@/lib/library/queries";
import type { Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

export function LikeButton({
  track,
  className,
  size = "size-5",
}: {
  track: Track;
  className?: string;
  size?: string;
}) {
  const liked = useIsLiked(track.id);
  const toggle = useToggleLike();
  return (
    <button
      type="button"
      aria-label={liked ? "Quitar de Me gusta" : "Me gusta"}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate({ track, liked });
      }}
      className={cn(
        "flex items-center justify-center rounded-full transition-transform active:scale-90",
        liked ? "text-accent" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Heart className={cn(size, liked && "fill-current")} />
    </button>
  );
}
