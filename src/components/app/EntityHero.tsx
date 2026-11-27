import type { ReactNode } from "react";
import { Play, Shuffle } from "lucide-react";
import { Cover } from "./Cover";
import { player } from "@/lib/player/engine";
import { getPlayerState, setPlayerState } from "@/lib/player/store";
import type { Track } from "@/lib/music/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function EntityHero({
  cover,
  kicker,
  title,
  subtitle,
  meta,
  tracks,
  context,
  actions,
  round,
}: {
  cover?: string | undefined;
  kicker?: string;
  title: string;
  subtitle?: ReactNode;
  meta?: string;
  tracks: Track[];
  context: string;
  actions?: ReactNode;
  round?: boolean;
}) {
  const t = useT();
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
            "size-[180px] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)] md:size-[176px]",
            !round && "rounded-[10px]",
          )}
        />
      </div>
      <div className="min-w-0 flex-1">
        {kicker && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
            {kicker}
          </p>
        )}
        <h1 className="mt-2 font-display text-[32px] font-bold leading-[1.02] tracking-[-0.045em] md:text-[46px]">
          {title}
        </h1>
        {subtitle && (
          <div className="mt-2 text-[15px] text-muted-foreground md:text-[16px]">{subtitle}</div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 md:justify-start">
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => playAll(false)}
            className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-[#111308] shadow-lg transition-transform active:scale-[0.97] disabled:opacity-40"
          >
            <Play className="size-4 fill-current" /> {t("common.play")}
          </button>
          <button
            type="button"
            aria-label={t("common.shuffle")}
            disabled={!tracks.length}
            onClick={() => playAll(true)}
            className="inline-flex size-10 items-center justify-center rounded-[9px] bg-white/[0.08] text-foreground transition-colors hover:bg-white/[0.12] disabled:opacity-40"
          >
            <Shuffle className="size-[18px]" />
          </button>
          {actions}
          {meta && (
            <span className="rounded-full bg-white/[0.04] px-3 py-1.5 text-[12px] text-muted-foreground">
              {meta}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

export function HeroIconButton({
  label,
  onClick,
  children,
  active,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-[9px] bg-white/[0.08] transition-colors hover:bg-white/[0.12]",
        active ? "text-headline" : "text-foreground",
      )}
    >
      {children}
    </button>
  );
}
