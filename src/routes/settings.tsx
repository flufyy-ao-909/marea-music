import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ExternalLink, LogOut, MicVocal, SlidersHorizontal, Smartphone, Sparkles } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { LyricsStyleButton } from "@/components/app/LyricsStyleMenu";
import { Switch } from "@/components/ui/switch";
import { logout } from "@/lib/liner/api";
import { onSessionChange, readSession, type LinerUser } from "@/lib/liner/session";
import { setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({ head: pageHead("Ajustes"), component: Settings });

const row = "flex w-full items-center justify-between gap-4 rounded-[15px] px-4 py-3.5 text-left transition-colors hover:bg-white/[0.045]";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">{title}</p>
      <div className="liner-card overflow-hidden rounded-[18px] p-1">{children}</div>
    </section>
  );
}

function Settings() {
  const [user, setUser] = useState<LinerUser | null>(null);
  const autoplay = usePlayer((s) => s.autoplay);

  useEffect(() => {
    const sync = () => setUser(readSession()?.user ?? null);
    sync();
    return onSessionChange(sync);
  }, []);

  const name = user?.displayName || user?.username || user?.email || "Tu cuenta";
  const initials = name.trim().slice(0, 1).toUpperCase();

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-6 md:px-8 md:pt-9">
      <h1 className="px-1 text-[28px] font-bold tracking-[-0.03em] md:text-[36px]">Ajustes</h1>

      <div className="relative mt-5 overflow-hidden rounded-[22px] border border-white/[0.08] bg-gradient-to-br from-accent/20 via-white/[0.04] to-transparent p-5">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-52 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative flex items-center gap-4">
          {user?.avatarUrl ? (
            <Cover
              src={user.avatarUrl}
              round
              className="size-16 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)]"
            />
          ) : (
            <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c9dd93,#70864a)] text-[22px] font-bold text-[#14180e] shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)]">
              {initials}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[18px] font-bold tracking-[-0.02em]">{name}</p>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              {user?.username ? `@${user.username}` : user?.email ?? "Sesión de Liner"}
            </p>
          </div>
          <span className="hidden rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/55 sm:block">
            {initials || "L"}
          </span>
        </div>
      </div>

      <Group title="Reproducción">
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Sparkles className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Reproducción automática</span>
              <span className="block text-[12px] text-muted-foreground">Al acabar la cola, sigue con canciones parecidas.</span>
            </span>
          </span>
          <Switch checked={autoplay} onCheckedChange={(value) => setPlayerState({ autoplay: value })} aria-label="Reproducción automática" />
        </div>
        <div className="mx-4 h-px bg-white/[0.05]" />
        <button type="button" onClick={() => setUi({ equalizerOpen: true })} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Ecualizador</span>
              <span className="block text-[12px] text-muted-foreground">10 bandas, presets y ajustes propios.</span>
            </span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Group>

      <Group title="Letras">
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <MicVocal className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Estilo de la letra</span>
              <span className="block text-[12px] text-muted-foreground">Efectos, default o minimal. Ajusta desenfoque, fondo, tamaño y desfase.</span>
            </span>
          </span>
          <LyricsStyleButton compact />
        </div>
      </Group>

      <Group title="Aplicación">
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Smartphone className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Instálala en tu móvil</span>
              <span className="block text-[12px] text-muted-foreground">Añádela a la pantalla de inicio desde el menú del navegador.</span>
            </span>
          </span>
        </div>
        <div className="mx-4 h-px bg-white/[0.05]" />
        <a
          href="https://tryliner.fun"
          target="_blank"
          rel="noreferrer"
          className={row}
        >
          <span className="min-w-0">
            <span className="block text-[14px] font-medium">Liner para escritorio</span>
            <span className="block text-[12px] text-muted-foreground">La app completa para Windows, macOS y Linux.</span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </a>
      </Group>

      <Group title="Cuenta">
        <button
          type="button"
          onClick={() => void logout()}
          className={cn(row, "text-destructive hover:bg-destructive/[0.08]")}
        >
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-destructive/10">
              <LogOut className="size-4" />
            </span>
            <span className="text-[14px] font-medium">Cerrar sesión</span>
          </span>
        </button>
      </Group>

      <div className="mt-8 px-1 text-[11px] leading-relaxed text-muted-foreground/50">
        <p>Liner Web · beta</p>
        <p className="mt-1">
          <a href="https://tryliner.fun/legal/terms-of-service" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-muted-foreground">
            Términos
          </a>{" "}
          ·{" "}
          <a href="https://tryliner.fun/legal/privacy-policy" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-muted-foreground">
            Privacidad
          </a>
        </p>
      </div>
    </div>
  );
}
