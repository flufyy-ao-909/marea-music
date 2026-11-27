import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Download,
  ExternalLink,
  LockKeyhole,
  LogOut,
  MessageCircle,
  MicVocal,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Cover } from "@/components/app/Cover";
import { LyricsStyleButton } from "@/components/app/LyricsStyleMenu";
import { Switch } from "@/components/ui/switch";
import { signOut } from "@/lib/auth/actions";
import { getSupabase } from "@/lib/auth/client";
import { useAuth } from "@/lib/auth/use-auth";
import { discordIdentity, userFromSupabase, userInitials } from "@/lib/auth/user";
import { setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { pageHead } from "@/lib/head";
import { ProfileEditor } from "@/components/settings/ProfileEditor";
import { isAppInstalled, promptInstall } from "@/lib/pwa-install";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: pageHead("Ajustes"),
  component: Settings,
});

const row =
  "flex w-full items-center justify-between gap-4 rounded-[15px] px-4 py-3.5 text-left transition-colors hover:bg-white/[0.045]";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
        {title}
      </p>
      <div className="marea-card overflow-hidden rounded-[18px] p-1">{children}</div>
    </section>
  );
}

function Settings() {
  const { user } = useAuth();
  const account = userFromSupabase(user);
  const autoplay = usePlayer((s) => s.autoplay);
  const [signingOut, setSigningOut] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [inDiscord, setInDiscord] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("marea:discord-member") === "1";
    } catch {
      return false;
    }
  });
  const discord = discordIdentity(user);

  // The Worker finishes the Discord OAuth and reports back on /settings.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = new URLSearchParams(window.location.search);
    const result = query.get("discord");
    if (!result) return;
    if (result === "joined") {
      toast.success("El bot te ha añadido al Discord de Marea");
      setInDiscord(true);
      try {
        window.localStorage.setItem("marea:discord-member", "1");
      } catch {
        // Private mode can reject storage; the row still updates this session.
      }
    } else if (result === "already") {
      toast.info("Ya estabas en el Discord de Marea");
      setInDiscord(true);
      try {
        window.localStorage.setItem("marea:discord-member", "1");
      } catch {
        // Private mode can reject storage; the row still updates this session.
      }
    } else if (result === "unconfigured") {
      toast.error("El bot de Discord todavía no está configurado.");
    } else {
      toast.error("No se pudo añadirte al Discord. Inténtalo de nuevo.");
    }
    query.delete("discord");
    const search = query.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
  }, []);

  const name = account?.displayName || account?.username || account?.email || "Tu cuenta";
  const initials = userInitials(account);

  const changePassword = async () => {
    if (newPassword.length < 8) {
      toast.error("La contraseña necesita al menos 8 caracteres.");
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await getSupabase().auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      toast.success("Contraseña actualizada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar la contraseña.");
    } finally {
      setSavingPassword(false);
    }
  };

  const connectDiscord = () => {
    // The Worker owns the OAuth callback so it can add the account to the guild
    // right after the user authorizes it, without an invite link.
    window.location.href = "/api/discord/join";
  };

  const installApp = async () => {
    if (isAppInstalled()) {
      toast.success("Marea ya está instalada en este dispositivo.");
      return;
    }
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      toast.success("Instalando Marea…");
      return;
    }
    if (outcome === "dismissed") return;
    toast.info("Abre el menú del navegador y elige «Añadir a pantalla de inicio».");
  };

  const leave = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-6 md:px-8 md:pt-9">
      <h1 className="px-1 text-[28px] font-bold tracking-[-0.03em] md:text-[36px]">Ajustes</h1>

      <div className="relative mt-5 overflow-hidden rounded-[22px] border border-white/[0.08] bg-gradient-to-br from-accent/20 via-white/[0.04] to-transparent p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 size-52 rounded-full bg-accent/15 blur-3xl"
        />
        <div className="relative flex items-center gap-4">
          {account?.avatarUrl ? (
            <Cover
              src={account.avatarUrl}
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
              {account?.email || "Cuenta de Marea"}
            </p>
          </div>
          <span className="hidden rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/55 sm:block">
            Marea
          </span>
        </div>
      </div>

      <Group title="Perfil">
        <ProfileEditor />
      </Group>

      <Group title="Reproducción">
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Sparkles className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Reproducción automática</span>
              <span className="block text-[12px] text-muted-foreground">
                Al acabar la cola, sigue con canciones parecidas.
              </span>
            </span>
          </span>
          <Switch
            checked={autoplay}
            onCheckedChange={(value) => setPlayerState({ autoplay: value })}
            aria-label="Reproducción automática"
          />
        </div>
        <div className="mx-4 h-px bg-white/[0.05]" />
        <button type="button" onClick={() => setUi({ equalizerOpen: true })} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Ecualizador</span>
              <span className="block text-[12px] text-muted-foreground">
                10 bandas, presets y ajustes propios.
              </span>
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
              <span className="block text-[12px] text-muted-foreground">
                Marea, neón, aurora, retro, limpio o minimal. Ajusta desenfoque, fondo, tamaño y
                desfase.
              </span>
            </span>
          </span>
          <LyricsStyleButton compact />
        </div>
      </Group>

      <Group title="Aplicación">
        <button type="button" onClick={() => void installApp()} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Smartphone className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Instálala en tu móvil</span>
              <span className="block text-[12px] text-muted-foreground">
                {isAppInstalled()
                  ? "Ya está instalada en este dispositivo."
                  : "Añádela a la pantalla de inicio desde el menú del navegador."}
              </span>
            </span>
          </span>
          <Download className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Group>

      <Group title="Comunidad">
        {discord || inDiscord ? (
          <div className={row}>
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent/10 text-accent">
                <MessageCircle className="size-4" />
              </span>
              <span>
                <span className="block text-[14px] font-medium">Discord conectado</span>
                <span className="block text-[12px] text-muted-foreground">
                  {discord?.username ? `@${discord.username} · ` : ""}El bot te ha añadido al
                  servidor de Marea.
                </span>
              </span>
            </span>
            <span className="text-[11px] font-semibold text-accent">Conectado</span>
          </div>
        ) : (
          <button type="button" onClick={() => connectDiscord()} className={row}>
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
                <MessageCircle className="size-4 text-accent" />
              </span>
              <span>
                <span className="block text-[14px] font-medium">Vincular Discord</span>
                <span className="block text-[12px] text-muted-foreground">
                  Autoriza con Discord y el bot te añade al servidor automáticamente.
                </span>
              </span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
          </button>
        )}
      </Group>

      <Group title="Seguridad">
        <div className="px-4 py-3.5">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <LockKeyhole className="size-4 text-muted-foreground" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">Cambiar contraseña</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                Se aplica también si has llegado desde un enlace de recuperación.
              </span>
            </span>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Nueva contraseña"
              className="h-10 min-w-0 flex-1 rounded-[9px] border border-white/10 bg-white/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-white/25"
            />
            <button
              type="button"
              onClick={() => void changePassword()}
              disabled={savingPassword || newPassword.length < 8}
              className="inline-flex h-10 items-center justify-center rounded-[9px] bg-white/[0.09] px-3.5 text-[12px] font-semibold transition-colors hover:bg-white/[0.14] disabled:opacity-40"
            >
              {savingPassword ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </Group>

      <Group title="Cuenta">
        <button
          type="button"
          onClick={() => void leave()}
          disabled={signingOut}
          className={cn(row, "text-destructive hover:bg-destructive/[0.08] disabled:opacity-50")}
        >
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-destructive/10">
              <LogOut className="size-4" />
            </span>
            <span className="text-[14px] font-medium">
              {signingOut ? "Cerrando sesión…" : "Cerrar sesión"}
            </span>
          </span>
        </button>
      </Group>

      <div className="mt-8 px-1 text-[11px] leading-relaxed text-muted-foreground/50">
        <p>Marea · beta</p>
        <p className="mt-1">Tu cuenta, tu música y tus listas en un solo lugar.</p>
      </div>
    </div>
  );
}
