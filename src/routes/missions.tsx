import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Sparkles, Target } from "lucide-react";
import { MissionsPanel } from "@/components/social/MissionsPanel";
import { Loading } from "@/components/app/Status";
import { useMyProfile } from "@/lib/social/feed-queries";
import { pageHead } from "@/lib/head";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/missions")({
  head: pageHead("Misiones"),
  component: MissionsPageGated,
});

function MissionsPageGated() {
  return (
    <SocialAgeGate>
      <MissionsPage />
    </SocialAgeGate>
  );
}

function MissionsPage() {
  const me = useMyProfile();

  return (
    <div className="pb-8">
      <header className="mx-5 mt-5 md:mx-8">
        <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
          <Target className="size-3.5 text-accent" /> Tu progreso
        </p>
        <h1 className="mt-1.5 font-display text-[30px] font-bold tracking-[-0.04em] md:text-[38px]">
          Misiones
        </h1>
        <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
          Todo lo que puedes hacer para subir de rango: escuchar, guardar, compartir y traer gente.
          Las etiquetas que ganes aparecen junto a tu nombre en toda la app.
        </p>
        {me.data && (
          <Link
            to="/u/$username"
            params={{ username: me.data.username }}
            className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-headline/85 transition-colors hover:text-headline"
          >
            Ver cómo queda mi perfil <ArrowUpRight className="size-3.5" />
          </Link>
        )}
      </header>

      {me.isLoading ? (
        <div className="mx-5 mt-6 md:mx-8">
          <Loading />
        </div>
      ) : me.data ? (
        <div className="-mt-4">
          <MissionsPanel profile={me.data} />
        </div>
      ) : (
        <p className="mx-5 mt-6 rounded-[14px] border border-foreground/[0.07] bg-foreground/[0.02] p-4 text-[13px] text-muted-foreground md:mx-8">
          No hemos podido cargar tu perfil. Vuelve a intentarlo en un momento.
        </p>
      )}

      <section className="mx-5 mt-5 rounded-[16px] border border-accent/20 bg-[linear-gradient(120deg,rgba(201,221,147,0.08),transparent)] p-4 md:mx-8">
        <p className="flex items-center gap-2 text-[12px] font-semibold text-headline">
          <Sparkles className="size-3.5" /> Las etiquetas raras no están aquí
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Hay páginas de Marea que no salen en el menú. Si das con ellas, algunas etiquetas aparecen
          solas. Empieza por el archivo.
        </p>
        <Link
          to="/archivo"
          className="mt-2 inline-flex h-8 items-center gap-1 rounded-[8px] bg-foreground/[0.07] px-2.5 text-[12px] font-semibold text-foreground/85 transition-colors hover:bg-foreground/[0.12]"
        >
          Abrir el archivo <ArrowUpRight className="size-3.5" />
        </Link>
      </section>
    </div>
  );
}
