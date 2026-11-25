import { useEffect, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { setUi, useUi } from "@/lib/ui-state";
import { useLyricsStyle } from "@/lib/player/lyrics-style";
import { useCoverPalette } from "@/lib/cover-palette";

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
  const palette = useCoverPalette(src);
  const vars = {
    "--ambient-a": palette.primary,
    "--ambient-b": palette.secondary,
    "--ambient-c": palette.accent,
  } as CSSProperties;

  return (
    <div
      aria-hidden
      style={vars}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className,
      )}
    >
      <div className={cn("absolute inset-0", stage ? "bg-background" : "liner-backdrop")} />

      {src && (
        <>
          <img
            key={`${src}-back`}
            src={src}
            alt=""
            draggable={false}
            className={cn(
              "ambient-cover",
              stage ? "ambient-cover-stage" : "ambient-cover-page",
              animated && "animate-cover-drift",
            )}
          />
          <img
            key={`${src}-front`}
            src={src}
            alt=""
            draggable={false}
            className={cn(
              "ambient-cover ambient-cover-echo",
              stage ? "opacity-25" : "opacity-10",
              animated && "animate-cover-drift-reverse",
            )}
          />
        </>
      )}

      <div className={cn("ambient-wash", animated && "animate-ambient-pan")} />
      <div className={cn("ambient-beam", animated && "animate-beam")} />
      <div
        className={cn(
          "ambient-orb ambient-orb-a",
          animated && "animate-float-a",
          stage ? "opacity-45" : "opacity-20",
        )}
      />
      <div
        className={cn(
          "ambient-orb ambient-orb-b",
          animated && "animate-float-b",
          stage ? "opacity-40" : "opacity-15",
        )}
      />
      <div className="ambient-grain" />
      <div className={stage ? "ambient-scrim-stage" : "ambient-scrim-page"} />
      <div className={cn("ambient-vignette", stage && "ambient-vignette-stage")} />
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
