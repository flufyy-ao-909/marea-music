import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Radio, Users } from "lucide-react";
import { launchCountdown, useLaunchStats } from "@/lib/social/launch";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/faro")({
  head: pageHead("El faro"),
  component: LighthousePage,
});

function LighthousePage() {
  const stats = useLaunchStats();
  const left = launchCountdown();

  const rows = [
    { label: "En el agua", value: stats.data?.members ?? 0, note: "cuentas en Marea" },
    { label: "Con Discord", value: stats.data?.verified ?? 0, note: "verificadas" },
    { label: "Por invitación", value: stats.data?.invites ?? 0, note: "llegadas con código" },
    {
      label: "Fundador",
      value: `${Math.max(0, 100 - (stats.data?.founder_slots ?? 100))}/100`,
      note: "plazas usadas",
    },
  ];

  return (
    <div className="relative mx-auto max-w-3xl overflow-hidden px-5 pb-12 pt-10 md:px-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[620px] -translate-x-1/2 rounded-full opacity-30 blur-[80px]"
        style={{
          background: "conic-gradient(from 180deg, transparent 0deg, #c9dd93 18deg, transparent 40deg)",
        }}
      />

      <div className="relative">
        <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/60">
          <Radio className="size-3.5 text-accent" /> Guardia nocturna
        </p>
        <h1 className="mt-2 font-display text-[34px] font-bold tracking-[-0.045em] md:text-[44px]">
          El faro sigue encendido.
        </h1>
        <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
          Esta página cuenta lo que ve el faro: cuánta gente hay dentro, cuánta llegó con invitación y
          cuánto queda para el lanzamiento. No se enlaza desde ningún sitio importante.
        </p>

        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {rows.map((row) => (
            <div
              key={row.label}
              className="rounded-[14px] border border-foreground/[0.07] bg-foreground/[0.025] p-4"
            >
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground/70">
                {row.label}
              </p>
              <p className="mt-1 font-display text-[30px] font-bold tabular-nums leading-none">
                {row.value}
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">{row.note}</p>
            </div>
          ))}
        </div>

        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-foreground/10 px-3 py-1 text-[11.5px] text-muted-foreground">
          <Users className="size-3.5" />
          {left.launched
            ? "El lanzamiento ya pasó; quien llegó antes conserva su etiqueta."
            : `Quedan ${left.days} días de cuenta atrás.`}
        </p>

        <div className="mt-7 flex flex-wrap gap-2">
          <Link
            to="/launch"
            className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background"
          >
            Ver la campaña <ArrowUpRight className="size-4" />
          </Link>
          <Link
            to="/archivo"
            className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-foreground/15 px-4 text-[13px] font-semibold text-foreground/80"
          >
            Volver al archivo
          </Link>
        </div>

        <p className="mt-8 text-[11.5px] text-muted-foreground/50">
          El haz gira cada doce segundos, aunque no haya nadie mirando.
        </p>
      </div>
    </div>
  );
}
