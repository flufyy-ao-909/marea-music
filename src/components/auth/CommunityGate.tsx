import { ExternalLink, LogOut, MessageCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { authConfig } from "@/lib/auth/config";

export function CommunityGate({
  message,
  onRecheck,
}: {
  message?: string | null;
  onRecheck: () => void;
}) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-x-hidden px-4 py-10">
      <div aria-hidden className="marea-backdrop absolute inset-0" />
      <div className="relative w-full max-w-[520px] rounded-[24px] border border-white/[0.08] bg-[#0b0c0a]/90 p-7 text-center shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-9">
        <span className="mx-auto flex size-14 items-center justify-center rounded-[17px] bg-accent/10 text-accent">
          <ShieldCheck className="size-7" />
        </span>
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
          Comunidad Marea
        </p>
        <h1 className="mt-2 text-[26px] font-bold tracking-[-0.03em]">Nos vemos en Discord</h1>
        <p className="mx-auto mt-2 max-w-[38ch] text-[13.5px] leading-relaxed text-muted-foreground">
          El bot de Marea verifica tu cuenta y te añade al servidor automáticamente. Si no ha
          podido, revisa tu sesión o entra con el botón de abajo.
        </p>
        {message && (
          <p className="mx-auto mt-4 rounded-[12px] border border-amber-300/20 bg-amber-300/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-amber-100/85">
            {message}
          </p>
        )}
        {authConfig.discordInviteUrl ? (
          <a
            href={authConfig.discordInviteUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-headline text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.99]"
          >
            <MessageCircle className="size-4" />
            Unirme al Discord de Marea
            <ExternalLink className="size-3.5" />
          </a>
        ) : (
          <p className="mt-6 rounded-[12px] border border-amber-300/20 bg-amber-300/[0.07] px-4 py-3 text-[12.5px] text-amber-100/85">
            La invitación al servidor todavía no está configurada. Pide el enlace al equipo de
            Marea.
          </p>
        )}
        <button
          type="button"
          onClick={onRecheck}
          className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[11px] border border-white/10 bg-white/[0.045] text-[12.5px] font-semibold text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground"
        >
          <RefreshCw className="size-3.5" />
          Reintentar verificación
        </button>
        <p className="mt-5 text-[11px] text-muted-foreground/45">
          El bot solo usa tu sesión de Discord para verificarte y añadirte; no publica nada.
        </p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground/60 underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <LogOut className="size-3" />
          Usar otra cuenta
        </button>
      </div>
    </main>
  );
}
