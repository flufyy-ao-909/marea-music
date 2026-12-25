import { createFileRoute, Link } from "@tanstack/react-router";
import { CassetteTape, Compass, LifeBuoy, Radar, Sparkles } from "lucide-react";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/archivo")({
  head: pageHead("El archivo"),
  component: ArchivePage,
});

const PAGES = [
  {
    to: "/cinta" as const,
    icon: CassetteTape,
    title: "La cinta",
    hint: "Alguien dejó una cinta en el cajón de la radio.",
    tone: "rgba(245,194,107,0.18)",
  },
  {
    to: "/faro" as const,
    icon: Radar,
    title: "El faro",
    hint: "Desde aquí se ve cuánta gente hay en el agua.",
    tone: "rgba(143,183,255,0.18)",
  },
  {
    to: "/naufragio" as const,
    icon: LifeBuoy,
    title: "Naufragio",
    hint: "La página que nadie debería encontrar.",
    tone: "rgba(255,138,92,0.16)",
  },
];

function ArchivePage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pb-10 pt-6 md:px-8">
      <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
        <Compass className="size-3.5 text-accent" /> Fuera del menú
      </p>
      <h1 className="mt-1.5 font-display text-[32px] font-bold tracking-[-0.045em] md:text-[42px]">
        El archivo
      </h1>
      <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
        Páginas de Marea que no están en la barra lateral. Existen, se mantienen y no hacen nada
        importante. Si das con ellas, ya son tuyas.
      </p>

      <ul className="mt-5 grid gap-2 sm:grid-cols-3">
        {PAGES.map(({ to, icon: Icon, title, hint, tone }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-full flex-col rounded-[16px] border border-foreground/[0.07] p-4 transition-colors hover:border-foreground/15 hover:bg-foreground/[0.03]"
              style={{ background: `linear-gradient(150deg, ${tone}, transparent 70%)` }}
            >
              <Icon className="size-5 text-foreground/70 transition-transform group-hover:-translate-y-0.5" />
              <p className="mt-3 text-[14px] font-semibold">{title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{hint}</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-8 rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
        <p className="flex items-center gap-2 text-[12.5px] font-semibold">
          <Sparkles className="size-3.5 text-accent" /> Cómo se llega sin este enlace
        </p>
        <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
          <li>· El archivo está al final de la barra lateral, casi transparente.</li>
          <li>· La cinta está escondida en la radio, entre los estilos.</li>
          <li>· A naufragio se llega equivocándose de dirección.</li>
        </ul>
      </div>

      <p className="mt-6 text-[11.5px] text-muted-foreground/60">
        Hay más de las que figuran aquí. Las que faltan no querían aparecer en una lista.
      </p>
    </div>
  );
}
