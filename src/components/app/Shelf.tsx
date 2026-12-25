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
  tone = "cream",
}: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  big?: boolean;
  action?: ReactNode;
  subtitle?: string;
  tone?: "cream" | "lime";
}) {
  return (
    <section className={cn("mt-8 first:mt-3", className)}>
      <div className="mb-3 flex items-end justify-between gap-4 px-5 md:px-7">
        <div className="min-w-0">
          <h2
            className={cn(
              "flex items-center gap-2 font-display font-semibold tracking-[-0.025em]",
              tone === "lime" ? "text-headline" : "text-[#f0f1ea]",
              big ? "text-[22px] md:text-[26px]" : "text-[17px] md:text-[19px]",
            )}
          >
            {icon && <span className="opacity-75 [&_svg]:size-5">{icon}</span>}
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-[11.5px] text-foreground/40">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Shelf({ children }: { children: ReactNode }) {
  return (
    <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto scroll-px-5 px-5 pb-1.5 md:scroll-px-7 md:px-7">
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
  | { to: "/shared/$id"; params: { id: string } }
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
    <div
      className={cn(
        "group shrink-0 snap-start",
        size === "lg" ? "w-[132px] sm:w-[142px] md:w-[152px]" : "w-[116px] md:w-[132px]",
      )}
    >
      <div className="relative">
        <Link
          {...link}
          aria-hidden="true"
          tabIndex={-1}
          className="block rounded-[6px] outline-none"
        >
          <Cover
            src={cover}
            alt={title}
            round={round}
            className={cn(
              "aspect-square w-full bg-fill transition duration-200 group-hover:brightness-[1.06]",
              round ? "rounded-full" : "rounded-[5px]",
            )}
          />
        </Link>
        {onPlay && (
          <button
            type="button"
            aria-label={`Reproducir ${title}`}
            onClick={onPlay}
            className="absolute bottom-1.5 right-1.5 flex size-9 translate-y-0 items-center justify-center rounded-full bg-headline text-background opacity-100 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.8)] transition-all duration-200 hover:brightness-105 active:scale-95 md:size-8 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100"
          >
            <Play className="size-3 translate-x-px fill-current" />
          </button>
        )}
      </div>
      <Link {...link} className="mt-2 block rounded-[6px] outline-none focus-visible:underline">
        <p
          className={cn(
            "truncate text-[13px] font-medium tracking-[-0.005em] text-foreground/90",
            round && "text-center",
          )}
        >
          {title}
        </p>
        {subtitle && (
          <p className={cn("mt-px truncate text-[11px] text-foreground/42", round && "text-center")}>
            {subtitle}
          </p>
        )}
      </Link>
    </div>
  );
}
