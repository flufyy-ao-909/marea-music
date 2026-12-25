import { Monitor } from "lucide-react";
import { usePlayer } from "@/lib/player/store";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Visible home of the official YouTube iframe. YouTube's developer policies
// require the player to stay on screen (not hidden, covered or in the
// background) while it plays, so this panel is shown only for YouTube tracks
// and the engine pauses playback when the page is hidden.
export function YouTubePanel() {
  const t = useT();
  const visible = usePlayer((state) => state.source === "youtube");
  const fullscreen = usePlayer((state) => state.fullscreen);
  if (!visible) return null;
  return (
    <div
      role="region"
      aria-label="YouTube"
      className={cn(
        "pointer-events-auto fixed left-1/2 z-[70] w-[min(92vw,400px)] -translate-x-1/2",
        fullscreen
          ? "top-[max(env(safe-area-inset-top),56px)]"
          : "bottom-[calc(122px+env(safe-area-inset-bottom))] md:bottom-[76px]",
      )}
    >
      <div className="marea-liquid-strong rounded-[20px] p-1.5">
        <div className="overflow-hidden rounded-[14px] bg-black shadow-[0_18px_60px_-18px_rgba(0,0,0,0.9)]">
          <div id="marea-yt-player" className="h-[200px] w-full sm:h-[225px]" />
        </div>
      </div>
      <p className="mt-1.5 flex items-center justify-center gap-1.5 rounded-[6px] bg-black/80 px-2 py-1 text-center text-[10.5px] leading-snug text-white/65 backdrop-blur">
        <Monitor className="size-3 shrink-0" aria-hidden />
        {t("player.youtubeNotice")}
      </p>
    </div>
  );
}
