import { ThumbsDown } from "lucide-react";
import { toast } from "sonner";
import { useDislikeMany, useDislikedTracks } from "@/lib/library/queries";
import type { Track } from "@/lib/music/model";
import { cn } from "@/lib/utils";

/**
 * "No me gusta nada de aquí": bans every song of the open list in one go, so a
 * mix that simply is not it stops coming back. The toast offers an undo.
 */
export function BanListButton({
  tracks,
  onBanned,
  className,
}: {
  tracks: Track[];
  onBanned?: () => void;
  className?: string;
}) {
  const disliked = useDislikedTracks();
  const many = useDislikeMany();
  const blocked = new Set((disliked.data ?? []).map((track) => track.id));
  const targets = tracks.filter((track) => track.id && !blocked.has(track.id));

  const ban = () => {
    if (!targets.length) {
      toast.info("Ya no aparecerá nada de aquí en tus mixes.");
      return;
    }
    many.mutate(
      { tracks: targets, disliked: false },
      {
        onSuccess: (count) => {
          toast.success(
            count === 1 ? "1 canción fuera de tus mixes" : `${count} canciones fuera de tus mixes`,
            {
              action: {
                label: "Deshacer",
                onClick: () => many.mutate({ tracks: targets, disliked: true }),
              },
            },
          );
          onBanned?.();
        },
      },
    );
  };

  return (
    <button
      type="button"
      title="No me gusta nada de aquí"
      onClick={ban}
      disabled={!tracks.length || many.isPending}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-[9px] border border-foreground/[0.12] px-3.5 text-[12.5px] font-medium text-foreground/65 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.97] disabled:opacity-40",
        className,
      )}
    >
      <ThumbsDown className="size-4" />
      No me gusta nada
    </button>
  );
}
