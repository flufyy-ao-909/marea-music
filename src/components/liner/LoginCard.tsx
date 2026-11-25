import { useCallback, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { login, LinerApiError, type HumanCheckMode } from "@/lib/liner/api";
import { HumanCheck } from "./HumanCheck";

export function LoginCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const resolver = useRef<((t: string | null) => void) | null>(null);

  const askHuman = useCallback(
    (_mode: HumanCheckMode) =>
      new Promise<string | null>((resolve) => {
        resolver.current = resolve;
        setChecking(true);
      }),
    [],
  );

  const finishCheck = useCallback((token: string | null) => {
    setChecking(false);
    resolver.current?.(token);
    resolver.current = null;
  }, []);

  const onToken = useCallback((t: string) => finishCheck(t), [finishCheck]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password, askHuman);
    } catch (err) {
      setError(err instanceof LinerApiError ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
      setChecking(false);
    }
  }

  const fieldClass =
    "h-11 w-full rounded-xl border border-transparent bg-input px-4 text-[15px] text-foreground placeholder:text-muted-foreground outline-none transition focus:border-ring focus:bg-fill-hover";

  return (
    <div className="liner-glass w-full max-w-sm rounded-[20px] p-7 shadow-2xl">
      <div className="flex items-center gap-3">
        <img src="/liner-icon.png" alt="" className="size-10 rounded-xl" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Liner Web</h1>
          <p className="text-sm text-muted-foreground">Inicia sesión con tu cuenta de Liner</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-7 space-y-3">
        <label className="block">
          <span className="sr-only">Correo electrónico</span>
          <input
            type="email"
            autoComplete="email"
            required
            placeholder="Correo electrónico"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="relative block">
          <span className="sr-only">Contraseña</span>
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${fieldClass} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" size="xl" className="w-full" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="animate-spin" />
              {checking ? "Esperando verificación…" : "Entrando…"}
            </>
          ) : (
            "Iniciar sesión"
          )}
        </Button>
      </form>

      {checking && <HumanCheck onToken={onToken} onCancel={() => finishCheck(null)} />}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        ¿No tienes cuenta?{" "}
        <a
          href="https://tryliner.fun"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Descarga Liner
        </a>
      </p>
    </div>
  );
}
