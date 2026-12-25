import { Headphones, Monitor } from "lucide-react";
import { canPlayInBackground, trackProvider, type Track } from "@/lib/music/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Small per-track notice: can it keep playing with the phone locked or in
// another app? Licensed tracks (Audius, Jamendo) and uploads can; YouTube
// catalog tracks play only in the visible iframe and pause in the background.
export function BackgroundBadge({ track, className }: { track: Track; className?: string }) {
  const t = useT();
  const ok = canPlayInBackground(track);
  const provider = trackProvider(track);
  const source =
    provider === "audius"
      ? "Audius"
      : provider === "jamendo"
        ? "Jamendo"
        : provider === "upload"
          ? "Marea"
          : provider === "youtube"
            ? "YouTube"
            : "Marea";
  const label = ok ? t("player.backgroundYes") : t("player.backgroundNo");
  const hint = ok ? t("player.backgroundYesHint") : t("player.backgroundNoHint");
  return (
    <span
      title={`${hint} · ${source}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[8.5px] font-semibold uppercase leading-none tracking-[0.04em] md:text-[9px]",
        ok ? "bg-emerald-400/10 text-emerald-300/80" : "bg-foreground/[0.055] text-foreground/38",
        className,
      )}
    >
      {ok ? (
        <Headphones className="size-2.5" aria-hidden />
      ) : (
        <Monitor className="size-2.5" aria-hidden />
      )}
      {label}
    </span>
  );
}
