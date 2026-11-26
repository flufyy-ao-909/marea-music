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
    <section className={cn("mt-10 first:mt-3", className)}>
      <div className="mb-4 flex items-end justify-between gap-4 px-5 md:px-8">
        <div className="min-w-0">
          <h2
            className={cn(
              "flex items-center gap-2 font-display font-semibold tracking-[-0.035em] text-headline",
              big ? "text-[30px] md:text-[38px]" : "text-[23px] md:text-[27px]",
            )}
          >
            {icon && <span className="text-headline/70 [&_svg]:size-5">{icon}</span>}
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-[12.5px] text-white/45">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Shelf({ children }: { children: ReactNode }) {
  return (
    <div className="no-scrollbar flex snap-x gap-3.5 overflow-x-auto scroll-px-5 px-5 pb-2 md:gap-4 md:scroll-px-8 md:px-8">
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
    <div
      className={cn(
        "group shrink-0 snap-start",
        size === "lg"
          ? "w-[160px] sm:w-[180px] md:w-[204px]"
          : "w-[138px] md:w-[164px]",
      )}
    >
      <div className="relative">
        <Link
          {...link}
          aria-hidden="true"
          tabIndex={-1}
          className="block rounded-[9px] outline-none"
        >
          <Cover
            src={cover}
            alt={title}
            round={round}
            className={cn(
              "aspect-square w-full bg-fill transition duration-300 group-hover:brightness-110",
              round ? "rounded-full" : "rounded-[8px]",
            )}
          />
        </Link>
        {onPlay && (
          <button
            type="button"
            aria-label={`Reproducir ${title}`}
            onClick={onPlay}
            className="absolute bottom-2 right-2 flex size-9 translate-y-1 items-center justify-center rounded-full bg-headline text-[#101208] opacity-0 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-all duration-200 hover:scale-105 active:scale-95 group-hover:translate-y-0 group-hover:opacity-100"
          >
            <Play className="size-3.5 translate-x-px fill-current" />
          </button>
        )}
      </div>
      <Link
        {...link}
        className="mt-2.5 block rounded-[6px] outline-none focus-visible:underline"
      >
        <p
          className={cn(
            "truncate text-[13.5px] font-semibold tracking-[-0.01em] text-white/90",
            round && "text-center",
          )}
        >
          {title}
        </p>
        {subtitle && (
          <p
            className={cn(
              "mt-0.5 truncate text-[11.5px] text-white/40",
              round && "text-center",
            )}
          >
            {subtitle}
          </p>
        )}
      </Link>
    </div>
  );
}
