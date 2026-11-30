import type { ReactNode } from "react";
import { frameById } from "@/lib/social/badges";
import { cn } from "@/lib/utils";

/** Grosor del aro según el tamaño del avatar. */
export function framePadding(size: "xs" | "sm" | "md" | "lg" | "xl"): number {
  return size === "xl" ? 8 : size === "lg" ? 6 : size === "md" ? 4 : 3;
}

/**
 * Decoración del avatar al estilo de Discord: un aro de varios materiales que
 * gira, con glow exterior, brillo especular y, en algunos, ornamento. Todo son
 * capas CSS, así que funciona con cualquier tamaño y sin imágenes.
 */
export function AvatarFrame({
  frameId,
  children,
  pad = 3,
  className,
  glow = true,
}: {
  frameId?: string | null | undefined;
  children: ReactNode;
  /** Grosor del aro en píxeles. */
  pad?: number | undefined;
  className?: string | undefined;
  glow?: boolean | undefined;
}) {
  const frame = frameById(frameId);
  if (frame.id === "none") return <>{children}</>;

  const mask = "radial-gradient(closest-side, transparent 58%, #000 62%)";

  return (
    <span className={cn("relative isolate inline-flex shrink-0 rounded-full", className)}>
      {glow && (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-[14%] rounded-full opacity-45 blur-[9px]"
          style={{ background: frame.ring }}
        />
      )}

      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-full",
          frame.animated === "spin" && "marea-frame-ring",
          frame.animated === "pulse" && "marea-frame-ring-pulse",
        )}
        style={{ background: frame.ring }}
      />

      <span
        aria-hidden
        className="marea-frame-shine pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            "linear-gradient(140deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.12) 26%, transparent 46%, transparent 70%, rgba(255,255,255,0.35) 100%)",
          maskImage: mask,
          WebkitMaskImage: mask,
          mixBlendMode: "overlay",
        }}
      />

      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          boxShadow: `inset 0 0 0 1px ${frame.edge}, inset 0 1px 2px rgba(255,255,255,0.4), inset 0 -1px 3px rgba(0,0,0,0.3)`,
        }}
      />

      {frame.ornament === "spark" && (
        <span
          aria-hidden
          className="marea-frame-spark pointer-events-none absolute -right-[1%] -top-[1%] size-[24%] rounded-full"
          style={{
            background: `radial-gradient(circle, #fff 0%, ${frame.edge} 45%, transparent 70%)`,
            boxShadow: `0 0 8px ${frame.edge}`,
          }}
        />
      )}

      {frame.ornament === "crown" && (
        <>
          {[0, 90, 180, 270].map((angle) => (
            <span
              key={angle}
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 size-[16%]"
              style={{
                transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-148%)`,
                clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
                background: frame.edge,
                filter: `drop-shadow(0 0 3px ${frame.edge})`,
              }}
            />
          ))}
        </>
      )}

      {/* El relleno deja ver el aro: el fondo oscuro va solo bajo el avatar. */}
      <span className="relative rounded-full" style={{ padding: Math.max(3, Math.round(pad)) }}>
        <span className="block rounded-full shadow-[0_0_0_1px_rgba(8,9,8,0.85)]">{children}</span>
      </span>
    </span>
  );
}
