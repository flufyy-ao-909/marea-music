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
    <header className="relative flex flex-col items-center gap-5 px-5 pb-6 pt-6 text-center md:flex-row md:items-end md:gap-6 md:px-7 md:pb-7 md:pt-7 md:text-left">
      <div className="relative shrink-0">
        <Cover
          src={cover}
          round={round}
          className={cn(
            "size-[136px] shadow-[0_16px_36px_-24px_rgba(0,0,0,0.9)] md:size-[140px]",
            !round && "rounded-[6px]",
          )}
        />
      </div>
      <div className="min-w-0 flex-1">
        {kicker && (
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
            {kicker}
          </p>
        )}
        <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[34px]">
          {title}
        </h1>
        {subtitle && (
          <div className="mt-1.5 text-[12.5px] text-muted-foreground md:text-[13px]">
            {subtitle}
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 md:justify-start">
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => playAll(false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-headline px-4 text-[12.5px] font-semibold text-background transition duration-200 active:scale-[0.97] disabled:opacity-40 md:h-8 md:px-3.5 md:text-[12px]"
          >
            <Play className="size-3.5 fill-current" /> {t("common.play")}
          </button>
          <button
            type="button"
            aria-label={t("common.shuffle")}
            disabled={!tracks.length}
            onClick={() => playAll(true)}
            className="inline-flex size-9 items-center justify-center rounded-[6px] bg-foreground/[0.07] text-foreground transition-colors hover:bg-foreground/[0.11] disabled:opacity-40 md:size-8"
          >
            <Shuffle className="size-4" />
          </button>
          {actions}
          {meta && (
            <span className="rounded-[5px] bg-foreground/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground">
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
        "inline-flex size-9 items-center justify-center rounded-[6px] bg-foreground/[0.07] transition-colors hover:bg-foreground/[0.11] md:size-8",
        active ? "text-headline" : "text-foreground",
      )}
    >
      {children}
    </button>
  );
}
