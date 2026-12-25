import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Gift, Radio, Sparkles, Users } from "lucide-react";
import { useLaunchStats, launchCountdown } from "@/lib/social/launch";
import { useInviteStats } from "@/lib/social/invites-queries";

export function LaunchStrip() {
  const stats = useLaunchStats();
  const invites = useInviteStats();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const left = launchCountdown(now);
  const members = stats.data?.members ?? 0;
  const foundersUsed = Math.max(0, 100 - (stats.data?.founder_slots ?? 100));
  const founderPercent = Math.min(100, Math.round((foundersUsed / 100) * 100));

  return (
    <section className="mx-5 mt-7 overflow-hidden rounded-[18px] border border-foreground/[0.08] bg-[linear-gradient(120deg,rgba(201,221,147,0.12),rgba(143,183,255,0.07)_55%,transparent)] md:mx-8">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-headline">
            <Radio className="size-3.5" /> Lanzamiento
          </p>
          <h2 className="mt-1 font-display text-[21px] font-bold tracking-[-0.03em] md:text-[24px]">
            {left.launched
              ? "Marea ya está abierta. Gracias por estar."
              : `Faltan ${left.days} días para el lanzamiento`}
          </h2>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {left.launched
              ? "Las etiquetas OG y Fundador siguen brillando en quien llegó primero."
              : `Las cuentas de antes de 2027 se quedan con la etiqueta OG para siempre.`}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-foreground/[0.08]">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#9de6d0,#c9dd93,#f5c26b)] transition-[width] duration-500"
                style={{ width: `${founderPercent}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {foundersUsed}/100 fundadores
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:flex-col sm:items-stretch">
          <Link
            to="/invite"
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-headline px-3 text-[12.5px] font-semibold text-background transition-transform active:scale-[0.97] sm:h-9 sm:flex-none"
          >
            <Gift className="size-3.5" /> Invitar
            <ArrowUpRight className="size-3.5" />
          </Link>
          <span className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[9px] border border-foreground/10 px-3 text-[11.5px] text-muted-foreground sm:h-9">
            <Sparkles className="size-3.5 text-accent" />
            {invites.data?.count ?? 0} invitaciones
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-foreground/[0.06] px-4 py-2.5 text-[11.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" /> {members} en Marea
        </span>
        <span>{stats.data?.verified ?? 0} verificadas en Discord</span>
        <span>{stats.data?.invites ?? 0} llegadas por invitación</span>
        <a
          href="/launch"
          className="ml-auto inline-flex items-center gap-1 font-semibold text-headline/80 transition-colors hover:text-headline"
        >
          Conocer la campaña <ArrowUpRight className="size-3" />
        </a>
      </div>
    </section>
  );
}
