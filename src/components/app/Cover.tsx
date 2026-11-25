import { useState } from "react";
import { Music } from "lucide-react";
import { cn } from "@/lib/utils";

function coverGradient(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return `linear-gradient(135deg, oklch(0.32 0.08 ${hue}), oklch(0.2 0.045 ${(hue + 48) % 360}))`;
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
        <div className="flex size-full items-center justify-center text-white/45">
          <Music className="size-1/3 drop-shadow-sm" />
        </div>
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/16 via-transparent to-white/[0.035]"
      />
    </div>
  );
}
