import { createFileRoute, Link } from "@tanstack/react-router";
import { Compass, LifeBuoy, Waves } from "lucide-react";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/naufragio")({
  head: pageHead("Naufragio"),
  component: ShipwreckPage,
});

function ShipwreckPage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-5 text-center md:px-8">
      <span className="flex size-14 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.03]">
        <LifeBuoy className="size-6 text-foreground/60" />
      </span>
      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/60">
        Zona sin cartografiar
      </p>
      <h1 className="mt-2 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.045em] md:text-[44px]">
        Aquí no hay nada, y eso es lo bueno.
      </h1>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted-foreground">
        Llegaste a la página que solo aparece cuando alguien escribe una dirección que no existe.
        Puedes quedarte a mirar el agua o volver.
      </p>

      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background"
        >
          <Waves className="size-4" /> Volver a la orilla
        </Link>
        <Link
          to="/archivo"
          className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-foreground/15 px-4 text-[13px] font-semibold text-foreground/80"
        >
          <Compass className="size-4" /> El archivo
        </Link>
      </div>

      <p className="mt-8 text-[11px] text-muted-foreground/40">
        Si llegaste aquí sin querer, no cuentes que existe.
      </p>
    </div>
  );
}
