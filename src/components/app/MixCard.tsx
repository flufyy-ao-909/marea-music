import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { HalftoneCover } from "./HalftoneCover";
import { player } from "@/lib/player/engine";
import type { DailyMix } from "@/lib/library/queries";

export function MixCard({ mix, index }: { mix: DailyMix; index: number }) {
  const subtitle = mix.artists?.slice(0, 3).join(", ") || mix.description || "Hecho para ti";

  return (
    <div className="group w-[132px] shrink-0 snap-start sm:w-[140px] md:w-[148px]">
      <div className="relative">
        <Link
          to="/mix/$id"
          params={{ id: mix.id }}
          aria-label={`Abrir ${mix.title}`}
          className="relative block aspect-square overflow-hidden rounded-[6px] bg-card outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-headline"
        >
          <HalftoneCover src={mix.coverUrl} className="absolute inset-0" />
          <img
            src="/marea-mark.png"
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-2 top-2 w-6 select-none opacity-95 brightness-0 invert drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] md:w-7"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
          <span className="pointer-events-none absolute inset-x-0 bottom-1.5 flex items-baseline gap-1 px-2.5">
            <span className="font-display text-[16px] font-extrabold leading-[0.85] tracking-[-0.06em] text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.35)] sm:text-[18px] md:text-[19px]">
              MIX
            </span>
            <span className="font-display text-[26px] font-extrabold leading-[0.85] tracking-[-0.06em] text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.35)] sm:text-[28px] md:text-[30px]">
              {index + 1}
            </span>
          </span>
        </Link>
        <button
          type="button"
          aria-label={`Reproducir ${mix.title}`}
          onClick={() => player().playTracks(mix.tracks, 0, `mix:${mix.id}`)}
          className="absolute bottom-1.5 right-1.5 flex size-9 translate-y-0 items-center justify-center rounded-full bg-headline text-background opacity-100 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.8)] transition-all duration-200 hover:brightness-105 active:scale-95 md:size-8 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100"
        >
          <Play className="size-3 translate-x-px fill-current" />
        </button>
      </div>
      <Link
        to="/mix/$id"
        params={{ id: mix.id }}
        className="mt-2 block min-w-0 outline-none focus-visible:underline"
      >
        <p className="truncate text-[13px] font-medium tracking-[-0.005em] text-foreground/90">
          {mix.title}
        </p>
        <p className="mt-px truncate text-[11px] text-foreground/42">{subtitle}</p>
      </Link>
    </div>
  );
}
