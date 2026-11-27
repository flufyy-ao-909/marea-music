import { ThumbsDown } from "lucide-react";
import { useIsDisliked, useToggleDislike } from "@/lib/library/queries";
import type { Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

export function DislikeButton({
  track,
  className,
  size = "size-5",
}: {
  track: Track;
  className?: string;
  size?: string;
}) {
  const disliked = useIsDisliked(track.id);
  const toggle = useToggleDislike();
  return (
    <button
      type="button"
      aria-label={disliked ? "Quitar de No me gusta" : "No me gusta"}
      aria-pressed={disliked}
      title={disliked ? "Quitar de No me gusta" : "No me gusta"}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate({ track, disliked });
      }}
      className={cn(
        "flex items-center justify-center rounded-full transition-transform active:scale-90",
        disliked ? "text-destructive" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <ThumbsDown className={cn(size, disliked && "fill-current")} />
    </button>
  );
}
