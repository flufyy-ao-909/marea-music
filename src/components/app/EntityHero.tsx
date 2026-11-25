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
    <header className="flex flex-col items-center gap-5 px-5 pb-6 pt-6 text-center md:flex-row md:items-end md:px-8 md:pt-10 md:text-left">
      <Cover src={cover} round={round} className={cn("size-[200px] shadow-2xl md:size-[168px]", !round && "rounded-[14px]")} />
      <div className="min-w-0 flex-1">
        {kicker && <p className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">{kicker}</p>}
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight md:text-[34px]">{title}</h1>
        {subtitle && <div className="mt-1 text-[16px] text-muted-foreground md:text-[17px]">{subtitle}</div>}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 md:justify-start">
          {meta && <span className="rounded-[9px] bg-fill px-3 py-1.5 text-[13px] text-muted-foreground">{meta}</span>}
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => playAll(false)}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-foreground px-5 text-[14px] font-semibold text-background transition-transform active:scale-95 disabled:opacity-40"
          >
            <Play className="size-4 fill-current" /> Reproducir
          </button>
          <button
            type="button"
            aria-label="Aleatorio"
            disabled={!tracks.length}
            onClick={() => playAll(true)}
            className="inline-flex size-10 items-center justify-center rounded-[10px] bg-fill text-foreground hover:bg-fill-hover disabled:opacity-40"
          >
            <Shuffle className="size-4" />
          </button>
          {actions}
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
      className={cn("inline-flex size-10 items-center justify-center rounded-[10px] bg-fill hover:bg-fill-hover", active ? "text-accent" : "text-foreground")}
    >
      {children}
    </button>
  );
}
