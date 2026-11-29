import { useEffect, useState } from "react";
import { AtSign, Check, Loader2, Sparkles } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { isValidUsername, markUsernameGateDone, suggestedUsername } from "@/lib/auth/username";
import { useUpdateProfile } from "@/lib/social/feed-queries";
import { cn } from "@/lib/utils";

export function UsernameGate({
  user,
  current,
  onDone,
}: {
  user: User | null;
  current: string;
  onDone: () => void;
}) {
  const update = useUpdateProfile();
  const [value, setValue] = useState(current || suggestedUsername(user));
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.id) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [user?.id]);

  const clean = value.trim().toLowerCase();
  const valid = isValidUsername(clean);

  const submit = () => {
    if (!isValidUsername(clean)) {
      setError("Entre 3 y 24 caracteres: letras, números o _.");
      return;
    }
    setError("");
    update.mutate(
      { username: clean },
      {
        onSuccess: () => {
          if (user?.id) markUsernameGateDone(user.id);
          onDone();
        },
        onError: (cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "No se pudo guardar el usuario.");
        },
      },
    );
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/80 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="username-gate-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-[22px] border border-white/[0.1] bg-[#0d0f0c] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)]">
        <div className="relative overflow-hidden px-5 pb-4 pt-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 size-52 rounded-full bg-accent/20 blur-3xl"
          />
          <p className="relative flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-headline">
            <Sparkles className="size-3.5" /> Último paso
          </p>
          <h2
            id="username-gate-title"
            className="relative mt-1.5 font-display text-[26px] font-bold tracking-[-0.04em]"
          >
            Elige tu usuario
          </h2>
          <p className="relative mt-1.5 text-[12.5px] leading-relaxed text-white/50">
            Es el nombre con el que te encontrarán en Marea. Podrás cambiarlo cuando quieras desde
            Ajustes.
          </p>
        </div>

        <div className="px-5 pb-5">
          <label className="block">
            <span className="mb-1.5 block text-[12px] text-muted-foreground">Usuario</span>
            <div className="relative">
              <AtSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={value}
                onChange={(event) => {
                  setValue(
                    event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9_]/g, "")
                      .slice(0, 24),
                  );
                  setError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submit();
                }}
                autoFocus
                autoComplete="username"
                spellCheck={false}
                maxLength={24}
                placeholder="tu_usuario"
                aria-invalid={Boolean(error)}
                className={cn(
                  "h-12 w-full rounded-[10px] border bg-white/[0.05] pl-9 pr-10 text-[15px] outline-none transition placeholder:text-muted-foreground/50",
                  error ? "border-destructive/60" : "border-white/12 focus:border-white/30",
                )}
              />
              {valid && !update.isPending && (
                <Check className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-accent" />
              )}
            </div>
            <span className="mt-1.5 block text-[11px] text-muted-foreground/70">
              {error || `${clean.length}/24 · minúsculas, números y guion bajo`}
            </span>
          </label>

          <button
            type="button"
            onClick={submit}
            disabled={!valid || update.isPending}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-headline text-[14px] font-semibold text-[#111308] transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {update.isPending && <Loader2 className="size-4 animate-spin" />}
            Entrar en Marea
          </button>
          <p className="mt-2.5 text-center text-[11px] text-muted-foreground/60">
            Tu código de invitación aparecerá en cuanto entres.
          </p>
        </div>
      </div>
    </div>
  );
}
