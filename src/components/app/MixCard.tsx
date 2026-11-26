import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { HalftoneCover } from "./HalftoneCover";
import { player } from "@/lib/player/engine";
import type { DailyMix } from "@/lib/liner/queries";

export function MixCard({ mix, index }: { mix: DailyMix; index: number }) {
  const subtitle =
    mix.artists?.slice(0, 3).join(", ") || mix.description || "Hecho para ti";

  return (
    <div className="group w-[156px] shrink-0 snap-start sm:w-[176px] md:w-[204px]">
      <div className="relative">
        <Link
          to="/mix/$id"
          params={{ id: mix.id }}
          aria-label={`Abrir ${mix.title}`}
          className="relative block aspect-square overflow-hidden rounded-[9px] bg-[#0c0e0a] outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-headline"
        >
          <HalftoneCover src={mix.coverUrl} className="absolute inset-0" />
          <img
            src="/liner-icon.png"
            alt=""
            aria-hidden
            draggable={false}
            className="pointer-events-none absolute left-2.5 top-2.5 size-7 rounded-[7px] shadow-[0_4px_14px_rgba(0,0,0,0.5)] ring-1 ring-white/25 md:left-3 md:top-3 md:size-8"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
          <span className="pointer-events-none absolute inset-x-0 bottom-1.5 inline-flex items-baseline gap-x-2 px-3 font-display text-[34px] font-extrabold leading-none tracking-[-0.06em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] sm:text-[38px] md:bottom-2 md:px-3.5 md:text-[42px]">
            <span>MIX</span>
            <span>{index + 1}</span>
          </span>
        </Link>
        <button
          type="button"
          aria-label={`Reproducir ${mix.title}`}
          onClick={() => player().playTracks(mix.tracks, 0, `mix:${mix.id}`)}
          className="absolute bottom-2 right-2 flex size-9 translate-y-1 items-center justify-center rounded-full bg-headline text-[#101208] opacity-0 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-all duration-200 hover:scale-105 active:scale-95 group-hover:translate-y-0 group-hover:opacity-100"
        >
          <Play className="size-3.5 translate-x-px fill-current" />
        </button>
      </div>
      <Link
        to="/mix/$id"
        params={{ id: mix.id }}
        className="mt-2.5 block min-w-0 outline-none focus-visible:underline"
      >
        <p className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-white/90">
          {mix.title}
        </p>
        <p className="mt-0.5 truncate text-[11.5px] text-white/45">{subtitle}</p>
      </Link>
    </div>
  );
}
