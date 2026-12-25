import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, CassetteTape, Play } from "lucide-react";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/cinta")({
  head: pageHead("La cinta"),
  component: TapePage,
});

function Reel({ duration }: { duration: string }) {
  return (
    <span
      className="relative flex size-[62px] animate-spin items-center justify-center rounded-full border-[3px] border-[#3a3a33] bg-[#111310]"
      style={{ animationDuration: duration }}
    >
      <span className="size-[18px] rounded-full bg-[#3a3a33]" />
      {[0, 60, 120].map((angle) => (
        <span
          key={angle}
          className="absolute left-1/2 top-1/2 h-[24px] w-[5px] -translate-x-1/2 rounded-full bg-[#3a3a33]"
          style={{ transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-19px)` }}
        />
      ))}
    </span>
  );
}

function TapePage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-5 pb-10 pt-8 text-center md:px-8">
      <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/60">
        <CassetteTape className="size-3.5 text-accent" /> Objeto encontrado
      </p>
      <h1 className="mt-2 font-display text-[32px] font-bold tracking-[-0.045em] md:text-[40px]">
        Cinta 01
      </h1>
      <p className="mt-1 text-[12.5px] text-muted-foreground">
        «para escuchar cuando llueve» · sin carátula, sin artista
      </p>

      <div className="mt-7 w-full max-w-[420px] rounded-[18px] border border-foreground/[0.08] bg-[linear-gradient(160deg,#2a271f,#171813_60%,#101110)] p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)]">
        <div className="rounded-[12px] border border-black/40 bg-[linear-gradient(180deg,#e9dfc0,#d8caa4)] p-3 text-left shadow-inner">
          <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.16em] text-[#6b6247]">
            <span>Marea</span>
            <span>C-60</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 rounded-[10px] border border-[#b3a482] bg-[#cbbd97] px-4 py-3">
            <Reel duration="5s" />
            <div className="h-[26px] flex-1 rounded-[3px] bg-[#4a4436]" />
            <Reel duration="7s" />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-[#6b6247]">
            Lado A · 01 Mi Wave · 02 Sal · 03 Lo que queda del verano · 04 Corriente
          </p>
        </div>
      </div>

      <p className="mt-6 max-w-md text-[13px] leading-relaxed text-foreground/70">
        No hay lista que abrir: la cinta está en la radio. Ponla y deja que suene lo que toque.
      </p>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          to="/radio"
          className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background"
        >
          <Play className="size-4 fill-current" /> Poner la cinta
        </Link>
        <Link
          to="/archivo"
          className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-foreground/15 px-4 text-[13px] font-semibold text-foreground/80"
        >
          Volver al archivo <ArrowUpRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
