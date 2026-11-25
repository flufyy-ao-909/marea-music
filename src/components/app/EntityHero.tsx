import type { ReactNode } from "react";
import { Play, Shuffle } from "lucide-react";
import { Cover } from "./Cover";
import { player } from "@/lib/player/engine";
import { getPlayerState, setPlayerState } from "@/lib/player/store";
import type { Track } from "@/lib/liner/model";
import { cn } from "@/lib/utils";

export function EntityHero({
  cover, kicker, title, subtitle, meta, tracks, context, actions, round,
}: {
  cover?: string | undefined; kicker?: string; title: string; subtitle?: ReactNode; meta?: string;
  tracks: Track[]; context: string; actions?: ReactNode; round?: boolean;
}) {
  const playAll = (shuffle: boolean) => {
    if (getPlayerState().shuffle !== shuffle) setPlayerState({ shuffle });
    player().playTracks(tracks, shuffle ? Math.floor(Math.random() * tracks.length) : 0, context);
  };
  return (
    <header className="relative flex flex-col items-center gap-6 px-5 pb-7 pt-7 text-center md:flex-row md:items-end md:gap-8 md:px-8 md:pb-9 md:pt-10 md:text-left">
      <div className="relative shrink-0">
        <div aria-hidden className="absolute -inset-6 -z-10 rounded-full bg-accent/10 blur-3xl" />
        <Cover
          src={cover}
          round={round}
          className={cn(
            "size-[188px] border border-white/[0.08] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)] md:size-[180px]",
            !round && "rounded-[18px]",
          )}
        />
      </div>
      <div className="min-w-0 flex-1">
        {kicker && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">{kicker}</p>
        )}
        <h1 className="mt-2 text-[30px] font-bold leading-[1.05] tracking-[-0.035em] md:text-[42px]">{title}</h1>
        {subtitle && <div className="mt-2 text-[15px] text-muted-foreground md:text-[16px]">{subtitle}</div>}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 md:justify-start">
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => playAll(false)}
            className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-foreground px-5 text-[14px] font-semibold text-background shadow-lg transition-transform active:scale-[0.97] disabled:opacity-40"
          >
            <Play className="size-4 fill-current" /> Reproducir
          </button>
          <button
            type="button"
            aria-label="Aleatorio"
            disabled={!tracks.length}
            onClick={() => playAll(true)}
            className="inline-flex size-11 items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] text-foreground transition-colors hover:bg-white/[0.08] disabled:opacity-40"
          >
            <Shuffle className="size-[18px]" />
          </button>
          {actions}
          {meta && <span className="rounded-full bg-white/[0.04] px-3 py-1.5 text-[12px] text-muted-foreground">{meta}</span>}
        </div>
      </div>
    </header>
  );
}

export function HeroIconButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex size-11 items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] transition-colors hover:bg-white/[0.08]",
        active ? "text-accent" : "text-foreground",
      )}
    >
      {children}
    </button>
  );
}
