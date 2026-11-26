import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { CoverMark } from "./CoverMark";

function coverGradient(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return `linear-gradient(145deg, oklch(0.42 0.12 ${hue}), oklch(0.24 0.07 ${(hue + 54) % 360}) 58%, oklch(0.17 0.035 ${(hue + 116) % 360}))`;
}

export function Cover({
  src,
  alt = "",
  className,
  round,
  priority,
  sizes,
}: {
  src?: string | undefined;
  alt?: string;
  className?: string | undefined;
  round?: boolean | undefined;
  priority?: boolean;
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const available = Boolean(src) && !failed;

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden bg-fill",
        round ? "rounded-full" : "rounded-[10px]",
        className,
      )}
      style={!available ? { backgroundImage: coverGradient(alt || src || "liner") } : undefined}
    >
      {available ? (
        <>
          {!loaded && (
            <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-white/[0.08] via-white/[0.02] to-transparent" />
          )}
          <img
            src={src}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            draggable={false}
            sizes={sizes}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "size-full object-cover transition-opacity duration-500",
              loaded ? "opacity-100" : "opacity-0",
            )}
          />
        </>
      ) : (
        <>
          <div aria-hidden className="cover-fallback-grid absolute inset-0 opacity-70" />
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(circle_at_30%_16%,rgba(255,255,255,0.16),transparent_58%)]"
          />
          <div className="relative flex size-full items-center justify-center">
            <CoverMark className="size-[42%] shadow-[0_14px_34px_rgba(0,0,0,0.4)]" />
          </div>
        </>
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/16 via-transparent to-white/[0.035]"
      />
    </div>
  );
}
