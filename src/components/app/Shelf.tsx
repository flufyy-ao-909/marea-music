import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { Cover } from "./Cover";
import { cn } from "@/lib/utils";

export function Section({
  title,
  icon,
  children,
  className,
  big,
  action,
  subtitle,
}: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  big?: boolean;
  action?: ReactNode;
  subtitle?: string;
}) {
  return (
    <section className={cn("mt-9 first:mt-2", className)}>
      <div className="mb-3 flex items-end justify-between gap-4 px-5 md:px-8">
        <div className="min-w-0">
          <h2
            className={cn(
              "flex items-center gap-2 font-semibold tracking-[-0.02em]",
              big ? "text-[28px] md:text-[34px]" : "text-[20px] md:text-[22px]",
            )}
          >
            {icon && <span className="text-muted-foreground [&_svg]:size-5">{icon}</span>}
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Shelf({ children }: { children: ReactNode }) {
  return (
    <div className="no-scrollbar flex snap-x gap-4 overflow-x-auto scroll-px-5 px-5 pb-2 md:scroll-px-8 md:px-8">
      {children}
    </div>
  );
}

type To =
  | { to: "/album/$id"; params: { id: string } }
  | { to: "/artist/$id"; params: { id: string } }
  | { to: "/collection/$id"; params: { id: string } }
  | { to: "/playlist/$id"; params: { id: string } }
  | { to: "/mix/$id"; params: { id: string } }
  | { to: "/library/liked" };

export function MediaCard({
  link,
  cover,
  title,
  subtitle,
  round,
  onPlay,
  size = "md",
}: {
  link: To;
  cover?: string | undefined;
  title: string;
  subtitle?: string | undefined;
  round?: boolean;
  onPlay?: (() => void) | undefined;
  size?: "md" | "lg";
}) {
  return (
    <div className={cn("group shrink-0 snap-start", size === "lg" ? "w-[172px] md:w-[204px]" : "w-[144px] md:w-[166px]")}>
      <div className="relative">
        <Link {...link} aria-hidden="true" tabIndex={-1} className="block rounded-[16px] outline-none">
          <Cover
            src={cover}
            alt={title}
            round={round}
            className={cn(
              "aspect-square w-full border border-white/[0.07] shadow-[0_18px_45px_-25px_rgba(0,0,0,0.95)] transition duration-300 group-hover:scale-[1.025] group-hover:border-white/[0.12] group-hover:shadow-[0_24px_55px_-24px_rgba(0,0,0,1)]",
              !round && "rounded-[15px]",
            )}
          />
        </Link>
        {onPlay && (
          <button
            type="button"
            aria-label={`Reproducir ${title}`}
            onClick={onPlay}
            className="absolute bottom-2.5 right-2.5 flex size-11 translate-y-0 items-center justify-center rounded-full bg-accent text-accent-foreground opacity-100 shadow-[0_10px_25px_-8px_oklch(0.66_0.23_25)] transition-all duration-200 hover:scale-105 active:scale-95 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100"
          >
            <Play className="size-5 fill-current" />
          </button>
        )}
      </div>
      <Link {...link} className="block rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-white/25">
        <p className={cn("mt-2.5 truncate text-[14px] font-semibold tracking-[-0.01em]", round && "text-center")}>{title}</p>
        {subtitle && (
          <p className={cn("mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted-foreground", round && "text-center")}>{subtitle}</p>
        )}
      </Link>
    </div>
  );
}
