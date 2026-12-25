import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Target } from "lucide-react";
import { nextRankForBadges, orderedBadges, rankForBadges } from "@/lib/social/badges";
import { useBadgeProgress } from "@/lib/social/feed-queries";

/** Acceso rápido a las misiones desde el feed: rango, avance y qué viene después. */
export function MissionsStrip() {
  const progress = useBadgeProgress();
  const badges = progress.data?.badges ?? [];
  const rank = rankForBadges(badges);
  const next = nextRankForBadges(badges);
  const count = orderedBadges(badges).length;
  const percent = next ? Math.min(100, Math.round((count / next.min) * 100)) : 100;

  if (!progress.data) return null;

  return (
    <Link
      to="/missions"
      className="mx-5 mt-4 flex items-center gap-3 rounded-[14px] border border-foreground/[0.07] bg-foreground/[0.02] p-3 transition-colors hover:border-foreground/12 hover:bg-foreground/[0.04] md:mx-8"
    >
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px]"
        style={{ background: `${rank.color}1f`, color: rank.color }}
      >
        <Target className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[12.5px] font-semibold">
            Misiones · <span style={{ color: rank.color }}>{rank.label}</span>
          </span>
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {count}
            {next ? `/${next.min}` : ""}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
          {next ? `Siguiente: ${next.label}` : "Rango máximo alcanzado"}
        </span>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-foreground/[0.08]">
          <span
            className="block h-full rounded-full"
            style={{ width: `${percent}%`, background: rank.color }}
          />
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
