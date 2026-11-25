import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { setUi, useUi } from "@/lib/ui-state";
import { useLyricsStyle } from "@/lib/player/lyrics-style";

// Content is the colour: the current page's cover tints the whole window, like desktop.
export function useBackdrop(url: string | undefined) {
  useEffect(() => {
    if (url) setUi({ backdrop: url });
  }, [url]);
}

export function AmbientStage({
  src,
  animated = true,
  variant = "page",
  className,
}: {
  src?: string | undefined;
  animated?: boolean;
  variant?: "page" | "stage";
  className?: string;
}) {
  const stage = variant === "stage";
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div className={cn("absolute inset-0", stage ? "bg-background" : "liner-backdrop")} />
      {src && (
        <img
          src={src}
          alt=""
          draggable={false}
          className={cn(
            "absolute inset-0 size-full object-cover saturate-150",
            stage
              ? "scale-150 opacity-50 blur-[100px]"
              : "scale-125 opacity-35 blur-[80px]",
            animated && "animate-drift",
          )}
        />
      )}
      <div
        className={cn(
          "ambient-orb ambient-orb-a",
          animated && "animate-float-a",
          stage ? "opacity-40" : "opacity-20",
        )}
      />
      <div
        className={cn(
          "ambient-orb ambient-orb-b",
          animated && "animate-float-b",
          stage ? "opacity-35" : "opacity-15",
        )}
      />
      {stage && (
        <div className="absolute inset-0 animate-sheen bg-gradient-to-r from-transparent via-white/[0.035] to-transparent" />
      )}
      <div
        className={cn(
          "absolute inset-0",
          stage
            ? "bg-gradient-to-b from-black/25 via-background/40 to-background"
            : "bg-gradient-to-b from-background/20 via-background/60 to-background",
        )}
      />
    </div>
  );
}

export function PageBackdrop() {
  const url = useUi((s) => s.backdrop);
  const { animatedBackground } = useLyricsStyle();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <AmbientStage src={url || undefined} animated={animatedBackground} variant="page" />
    </div>
  );
}
