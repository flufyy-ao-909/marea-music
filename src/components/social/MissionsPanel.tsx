import { Check, Loader2, RefreshCw } from "lucide-react";
import {
  BADGES,
  missionProgress,
  nextRankForBadges,
  orderedBadges,
  rankForBadges,
} from "@/lib/social/badges";
import type { Profile } from "@/lib/social/feed";
import { useBadgeProgress } from "@/lib/social/feed-queries";
import { cn } from "@/lib/utils";
import { BadgeGlyph } from "./UserBadges";

export function MissionsPanel({ profile }: { profile: Profile }) {
  const progress = useBadgeProgress();
  const badges = progress.data?.badges ?? profile.badges ?? [];
  const rank = rankForBadges(badges);
  const next = nextRankForBadges(badges);
  const count = orderedBadges(badges).length;
  const percent = next ? Math.min(100, Math.round((count / next.min) * 100)) : 100;

  if (progress.isError) {
    return (
      <section className="mx-5 mt-6 rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4 md:mx-8">
        <p className="text-[14px] font-semibold">Misiones</p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          No se pudieron cargar tus misiones ahora mismo.
        </p>
        <button
          type="button"
          onClick={() => void progress.refetch()}
          className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.07] px-2.5 text-[12px] font-semibold text-foreground/80 transition-colors hover:text-foreground"
        >
          <RefreshCw className="size-3.5" /> Reintentar
        </button>
      </section>
    );
  }

  return (
    <section className="mx-5 mt-6 overflow-hidden rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] md:mx-8">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/[0.06] p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
            Tu progreso
          </p>
          <h2 className="mt-1 font-display text-[24px] font-bold tracking-[-0.035em]">Misiones</h2>
          <p className="mt-1 max-w-md text-[12.5px] text-muted-foreground">
            Gana etiquetas con lo que haces en Marea y sube de rango. Se muestran junto a tu nombre.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void progress.refetch()}
          disabled={progress.isFetching}
          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-foreground/10 bg-foreground/[0.04] px-2.5 text-[11.5px] font-semibold text-foreground/75 transition-colors hover:bg-foreground/[0.08] hover:text-foreground disabled:opacity-50"
        >
          {progress.isFetching ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          Actualizar
        </button>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[190px_1fr]">
        <div
          className="rounded-[14px] border p-3.5"
          style={{ borderColor: `${rank.color}33`, background: `${rank.color}0a` }}
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
            Rango actual
          </p>
          <p
            className="mt-1 font-display text-[25px] font-bold tracking-[-0.03em]"
            style={{ color: rank.color }}
          >
            {rank.label}
          </p>
          <p className="text-[11.5px] text-muted-foreground">
            {count} de {BADGES.length} etiquetas
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${percent}%`, background: rank.color }}
            />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {next
              ? `Te faltan ${Math.max(0, next.min - count)} para ${next.label}.`
              : "Rango máximo alcanzado. Tu marea está completa."}
          </p>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2">
          {BADGES.map((badge) => {
            const mission = missionProgress(
              badge,
              progress.data,
              profile,
              progress.data?.invites ?? 0,
            );
            const width = mission.done ? 100 : (mission.current / mission.target) * 100;
            return (
              <li
                key={badge.id}
                className={cn(
                  "rounded-[12px] border p-2.5 transition-colors",
                  mission.done
                    ? "border-foreground/[0.08] bg-foreground/[0.035]"
                    : "border-foreground/[0.05] bg-transparent",
                )}
              >
                <div className="flex items-start gap-2">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-[8px]"
                    style={{ background: `${badge.color}14` }}
                  >
                    {mission.done ? (
                      <Check className="size-3.5" style={{ color: badge.color }} />
                    ) : (
                      <BadgeGlyph badge={badge} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "truncate text-[12px] font-semibold",
                          !mission.done && "text-foreground/75",
                        )}
                      >
                        {badge.label}
                      </p>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {mission.done ? "Hecha" : `${mission.current}/${mission.target}`}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {badge.requirement}
                    </p>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{
                          width: `${width}%`,
                          background: mission.done ? badge.color : `${badge.color}88`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {next && (
        <p className="border-t border-foreground/[0.06] px-4 py-2.5 text-[11.5px] text-muted-foreground">
          Siguiente rango: <span style={{ color: next.color }}>{next.label}</span> · {next.blurb}
        </p>
      )}
    </section>
  );
}
