import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { Cover } from "./Cover";
import { cn } from "@/lib/utils";

export function Section({ title, icon, children, className, big }: { title: string; icon?: ReactNode; children: ReactNode; className?: string; big?: boolean }) {
  return (
    <section className={cn("mt-8 first:mt-2", className)}>
      <h2 className={cn("mb-3 flex items-center gap-2 px-5 font-semibold tracking-tight md:px-8", big ? "text-[28px] md:text-[34px]" : "text-[20px] md:text-[22px]")}>
        {icon && <span className="text-muted-foreground [&_svg]:size-5">{icon}</span>}
        {title}
      </h2>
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
  link, cover, title, subtitle, round, onPlay, size = "md",
}: { link: To; cover?: string | undefined; title: string; subtitle?: string | undefined; round?: boolean; onPlay?: (() => void) | undefined; size?: "md" | "lg" }) {
  return (
    <div className={cn("group shrink-0 snap-start", size === "lg" ? "w-[180px] md:w-[210px]" : "w-[140px] md:w-[164px]")}>
      <div className="relative">
        <Link {...link} className="block outline-none" aria-label={title}>
          <Cover src={cover} round={round} className={cn("aspect-square w-full shadow-lg transition-transform group-hover:scale-[1.02]", !round && "rounded-[12px]")} />
        </Link>
        {onPlay && (
          <button
            type="button"
            aria-label={`Reproducir ${title}`}
            onClick={onPlay}
            className="absolute bottom-2 right-2 flex size-11 translate-y-1 items-center justify-center rounded-full bg-accent text-accent-foreground opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100 max-md:hidden"
          >
            <Play className="size-5 fill-current" />
          </button>
        )}
      </div>
      <Link {...link} className="block outline-none">
        <p className={cn("mt-2 truncate text-[14px] font-medium", round && "text-center")}>{title}</p>
        {subtitle && <p className={cn("line-clamp-2 text-[13px] text-muted-foreground", round && "text-center")}>{subtitle}</p>}
      </Link>
    </div>
  );
}
