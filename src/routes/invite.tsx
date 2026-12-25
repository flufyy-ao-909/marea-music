import { createFileRoute } from "@tanstack/react-router";
import { Gift, Radio, Sparkles, Trophy, Users } from "lucide-react";
import { InvitePanel } from "@/components/social/InvitePanel";
import { pageHead } from "@/lib/head";
import { useLaunchStats } from "@/lib/social/launch";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/invite")({
  head: pageHead("Invitaciones"),
  component: InvitePageGated,
});

function InvitePageGated() {
  return (
    <SocialAgeGate>
      <InvitePage />
    </SocialAgeGate>
  );
}

function InvitePage() {
  const stats = useLaunchStats();
  const founders = 100 - (stats.data?.founder_slots ?? 100);

  return (
    <div className="mx-auto max-w-2xl px-5 pb-10 pt-6 md:px-8 md:pt-9">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-headline">
        <Radio className="size-3.5" /> Lanzamiento de Marea
      </p>
      <h1 className="mt-1.5 font-display text-[34px] font-bold tracking-[-0.045em] md:text-[44px]">
        Invita y desbloquea
      </h1>
      <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-foreground/50 md:text-[14px]">
        Marea crece de boca en boca. Trae a tus personas, sube de nivel tu perfil y llévate marcos,
        etiquetas y colores que no se compran.{" "}
        <a
          href="/launch"
          className="font-semibold text-headline underline-offset-2 hover:underline"
        >
          Ver la campaña
        </a>
      </p>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          {
            icon: Users,
            label: "En Marea",
            value: stats.data?.members ?? 0,
          },
          {
            icon: Sparkles,
            label: "Verificadas",
            value: stats.data?.verified ?? 0,
          },
          {
            icon: Trophy,
            label: "Fundadores",
            value: `${Math.min(founders, 100)}/100`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[14px] border border-foreground/[0.07] bg-foreground/[0.03] px-3 py-2.5"
          >
            <item.icon className="size-4 text-muted-foreground" />
            <p className="mt-1.5 font-display text-[20px] font-bold tabular-nums leading-none">
              {item.value}
            </p>
            <p className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground/70">
              {item.label}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <InvitePanel />
      </div>

      <section className="mt-6 rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
        <div className="flex items-center gap-2">
          <Gift className="size-4 text-accent" />
          <h2 className="text-[14px] font-semibold">Cómo funciona</h2>
        </div>
        <ol className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
          <li>
            <span className="font-semibold text-foreground/85">1.</span> Comparte tu enlace o tu código.
          </li>
          <li>
            <span className="font-semibold text-foreground/85">2.</span> La otra persona lo canjea al
            entrar (o desde esta página si ya tiene cuenta).
          </li>
          <li>
            <span className="font-semibold text-foreground/85">3.</span> Los premios se activan solos: en
            tu perfil verás los marcos y etiquetas nuevos.
          </li>
        </ol>
        <p className="mt-3 text-[11.5px] text-muted-foreground/60">
          Las cuentas verificadas (Discord vinculado) cuentan igual, pero además ayudan a mantener
          la comunidad limpia.
        </p>
      </section>
    </div>
  );
}
