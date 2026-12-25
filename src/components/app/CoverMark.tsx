import { cn } from "@/lib/utils";

/**
 * The Marea wave mark as a small glass badge, using the transparent glyph
 * so real artwork stays readable underneath.
 */
export function CoverMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-foreground/25 bg-black/45 shadow-[0_6px_20px_rgba(0,0,0,0.42)] backdrop-blur-md isolate",
        className,
      )}
    >
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.24),transparent_64%)]" />
      <img
        src="/marea-mark.png"
        alt=""
        draggable={false}
        className="relative size-[62%] object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
      />
    </span>
  );
}
