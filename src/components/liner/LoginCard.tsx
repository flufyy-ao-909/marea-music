import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, AudioLines, Check, Eye, EyeOff, Library, Loader2, Sparkles, X } from "lucide-react";
import {
  login,
  register,
  LinerApiError,
  type HumanCheckAction,
  type HumanCheckMode,
} from "@/lib/liner/api";
import { useUsernameAvailability } from "@/lib/liner/use-username-availability";
import { HumanCheck } from "./HumanCheck";
import { cn } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

type Mode = "login" | "register";
type Step = 1 | 2;
type ErrorField = "email" | "password" | "confirm" | "username" | "displayName" | null;

const fieldClass =
  "h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.055] px-4 text-[16px] text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-white/25 focus:bg-white/[0.08] focus:ring-4 focus:ring-white/[0.04] disabled:opacity-60";
const labelClass = "mb-2 block text-[13px] font-medium text-muted-foreground";

function describeError(error: unknown): { message: string; field: ErrorField } {
  if (!(error instanceof LinerApiError)) {
    return { message: "No se pudo conectar con Liner. Inténtalo de nuevo.", field: null };
  }
  if (error.status === 429) {
    return { message: "Ya se creó una cuenta desde esta red. Inicia sesión con ella.", field: null };
  }
  if (error.code?.startsWith("TURNSTILE_")) {
    return { message: "No se pudo completar la verificación humana. Inténtalo otra vez.", field: null };
  }
  switch (error.code) {
    case "INVALID_CREDENTIALS":
      return { message: "Correo o contraseña incorrectos.", field: "password" };
    case "EMAIL_ALREADY_USED":
      return { message: "Ese correo ya tiene una cuenta. Inicia sesión.", field: "email" };
    case "USERNAME_TAKEN":
      return { message: "Ese nombre de usuario ya está en uso.", field: "username" };
    case "INVALID_USERNAME":
      return { message: "Usa entre 3 y 30 caracteres: minúsculas, números o _.", field: "username" };
    case "INVALID_INPUT":
      return { message: "Revisa los datos e inténtalo de nuevo.", field: "displayName" };
    default:
      return { message: error.message || "No se pudo completar la operación.", field: null };
  }
}

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[11px] border border-white/10 bg-white/[0.06] text-foreground [&_svg]:size-4">
        {icon}
      </span>
      <span>
        <span className="block text-[14px] font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{text}</span>
      </span>
    </li>
  );
}

export function LoginCard() {
  const [mode, setMode] = useState<Mode>("login");
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<ErrorField>(null);
  const [checking, setChecking] = useState(false);
  const [checkAction, setCheckAction] = useState<HumanCheckAction>("login");
  const resolver = useRef<((token: string | null) => void) | null>(null);
  const usernameStatus = useUsernameAvailability(username, mode === "register" && step === 2);

  const askHuman = useCallback(
    (_mode: HumanCheckMode, action: HumanCheckAction) =>
      new Promise<string | null>((resolve) => {
        resolver.current = resolve;
        setCheckAction(action);
        setChecking(true);
      }),
    [],
  );

  const finishCheck = useCallback((token: string | null) => {
    setChecking(false);
    resolver.current?.(token);
    resolver.current = null;
  }, []);

  const onToken = useCallback((token: string) => finishCheck(token), [finishCheck]);

  const clearError = () => {
    if (error) setError(null);
    if (errorField) setErrorField(null);
  };

  const fail = (message: string, field: ErrorField = null) => {
    setError(message);
    setErrorField(field);
  };

  const selectMode = (next: Mode) => {
    if (busy || next === mode) return;
    setMode(next);
    setStep(1);
    setPassword("");
    setConfirmPassword("");
    setError(null);
    setErrorField(null);
  };

  const continueToProfile = () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      fail("Escribe un correo electrónico válido.", "email");
      return;
    }
    if (password.length < 8) {
      fail("La contraseña necesita al menos 8 caracteres.", "password");
      return;
    }
    if (password !== confirmPassword) {
      fail("Las contraseñas no coinciden.", "confirm");
      return;
    }
    if (!username) {
      const suggested = normalizedEmail.split("@")[0]?.replace(/[^a-z0-9_]/g, "").slice(0, 30) ?? "";
      if (suggested.length >= 3) setUsername(suggested);
    }
    if (!displayName) {
      const suggested = normalizedEmail.split("@")[0] ?? "";
      if (suggested) setDisplayName(suggested);
    }
    setError(null);
    setErrorField(null);
    setStep(2);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;

    if (mode === "login") {
      const normalizedEmail = email.trim().toLowerCase();
      if (!EMAIL_RE.test(normalizedEmail)) {
        fail("Escribe un correo electrónico válido.", "email");
        return;
      }
      if (!password) {
        fail("Escribe tu contraseña.", "password");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await login(normalizedEmail, password, askHuman);
      } catch (next) {
        const described = describeError(next);
        fail(described.message, described.field);
      } finally {
        setBusy(false);
        setChecking(false);
      }
      return;
    }

    if (step === 1) {
      continueToProfile();
      return;
    }

    const normalizedUsername = username.trim().toLowerCase();
    if (!USERNAME_RE.test(normalizedUsername)) {
      fail("Usa entre 3 y 30 caracteres: minúsculas, números o _.", "username");
      return;
    }
    if (usernameStatus === "taken") {
      fail("Ese nombre de usuario ya está en uso.", "username");
      return;
    }
    if (!displayName.trim()) {
      fail("Escribe el nombre que verán los demás.", "displayName");
      return;
    }

    setBusy(true);
    setError(null);
    setErrorField(null);
    try {
      await register(
        {
          email: email.trim().toLowerCase(),
          password,
          username: normalizedUsername,
          displayName: displayName.trim(),
        },
        askHuman,
      );
    } catch (next) {
      const described = describeError(next);
      if (described.field === "email") setStep(1);
      fail(described.message, described.field);
    } finally {
      setBusy(false);
      setChecking(false);
    }
  }

  const heading =
    mode === "login" ? "Bienvenido de nuevo" : step === 1 ? "Crea tu cuenta" : "Elige tu perfil";
  const subheading =
    mode === "login"
      ? "Entra con tu cuenta de Liner y sigue donde lo dejaste."
      : step === 1
        ? "Un correo, una contraseña y tu música te espera."
        : "Así te verán en Liner. Puedes cambiarlo más adelante.";

  return (
    <div className="relative w-full max-w-[980px] overflow-hidden rounded-[28px] border border-white/10 bg-[#0d0e11]/85 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl md:grid md:grid-cols-[0.92fr_1.08fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/[0.07] bg-gradient-to-br from-accent/25 via-[#1a1116] to-[#0b0c10] p-10 md:flex md:flex-col md:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-accent/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 size-72 rounded-full bg-[oklch(0.5_0.16_300)]/20 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <img src="/liner-icon.png" alt="" className="size-10 rounded-[12px] shadow-lg" />
            <span className="text-[19px] font-semibold tracking-tight">
              Liner <span className="text-white/45">Web</span>
            </span>
          </div>
          <p className="mt-12 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
            Tu música, sin ruido
          </p>
          <h2 className="mt-3 max-w-[300px] text-[30px] font-bold leading-[1.08] tracking-[-0.03em]">
            Toda tu música.
            <br />
            En cualquier lugar.
          </h2>
          <p className="mt-4 max-w-[290px] text-[14px] leading-relaxed text-white/55">
            Liner Web: tu biblioteca, tus mixes y letras que siguen cada palabra.
          </p>
        </div>
        <ul className="relative mt-10 space-y-5">
          <Feature icon={<Sparkles />} title="Letras sincronizadas" text="La letra avanza contigo, línea a línea y palabra a palabra." />
          <Feature icon={<AudioLines />} title="Sonido a tu manera" text="Ecualizador de 10 bandas con presets y ajustes propios." />
          <Feature icon={<Library />} title="Tu biblioteca de siempre" text="Me gusta, listas y artistas favoritos ya están aquí." />
        </ul>
        <p className="relative mt-10 text-[11px] text-white/35">Diseñado para escuchar mejor.</p>
      </aside>

      <section className="relative p-6 sm:p-9 md:p-10">
        <div className="mb-7 flex items-center gap-2.5 md:hidden">
          <img src="/liner-icon.png" alt="" className="size-9 rounded-[11px]" />
          <span className="text-[17px] font-semibold tracking-tight">
            Liner <span className="text-white/45">Web</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-[14px] bg-white/[0.05] p-1" role="tablist" aria-label="Acceso">
          {(
            [
              { id: "login", label: "Iniciar sesión" },
              { id: "register", label: "Crear cuenta" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              onClick={() => selectMode(item.id)}
              className={cn(
                "h-10 rounded-[11px] text-[13px] font-semibold transition-colors",
                mode === item.id
                  ? "bg-foreground text-background shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-7">
          <h1 className="text-[26px] font-bold tracking-[-0.025em] sm:text-[30px]">{heading}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{subheading}</p>
        </div>

        <form onSubmit={submit} noValidate className="mt-6">
          <div className="space-y-4">
            {mode === "login" || step === 1 ? (
              <>
                <label className="block">
                  <span className={labelClass}>Correo electrónico</span>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="tu@correo.com"
                    value={email}
                    disabled={busy}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError();
                    }}
                    aria-invalid={errorField === "email"}
                    className={cn(fieldClass, errorField === "email" && "border-destructive/50")}
                  />
                </label>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[13px] font-medium text-muted-foreground">Contraseña</span>
                    <span className="text-[11px] text-muted-foreground/60">
                      {mode === "register" ? "Mínimo 8 caracteres" : ""}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      placeholder={mode === "login" ? "Tu contraseña" : "Crea una contraseña"}
                      value={password}
                      disabled={busy}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearError();
                      }}
                      aria-invalid={errorField === "password"}
                      className={cn(fieldClass, "pr-12", errorField === "password" && "border-destructive/50")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                    </button>
                  </div>
                </div>

                {mode === "register" && (
                  <div>
                    <span className={labelClass}>Repite la contraseña</span>
                    <div className="relative">
                      <input
                        type={showConfirm ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Repite la contraseña"
                        value={confirmPassword}
                        disabled={busy}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          clearError();
                        }}
                        aria-invalid={errorField === "confirm"}
                        className={cn(fieldClass, "pr-12", errorField === "confirm" && "border-destructive/50")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? "Ocultar contraseña" : "Mostrar contraseña"}
                        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {showConfirm ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div>
                  <span className={labelClass}>Nombre de usuario</span>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[15px] font-medium text-muted-foreground/70">
                      @
                    </span>
                    <input
                      type="text"
                      inputMode="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      autoFocus
                      placeholder="tu_usuario"
                      value={username}
                      disabled={busy}
                      onChange={(e) => {
                        setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                        clearError();
                      }}
                      aria-invalid={errorField === "username" || usernameStatus === "taken"}
                      className={cn(fieldClass, "pl-9", (errorField === "username" || usernameStatus === "taken") && "border-destructive/50")}
                    />
                  </div>
                  <p
                    aria-live="polite"
                    className={cn(
                      "mt-1.5 flex items-center gap-1.5 text-[11px]",
                      usernameStatus === "taken" ? "text-destructive" : usernameStatus === "available" ? "text-success" : "text-muted-foreground/70",
                    )}
                  >
                    {usernameStatus === "checking" && <Loader2 className="size-3 animate-spin" />}
                    {usernameStatus === "available" && <Check className="size-3" />}
                    {usernameStatus === "taken" && <X className="size-3" />}
                    {usernameStatus === "taken"
                      ? "Ese nombre ya está en uso."
                      : usernameStatus === "available"
                        ? "Nombre disponible."
                        : usernameStatus === "checking"
                          ? "Comprobando disponibilidad…"
                          : "3-30 caracteres. Minúsculas, números o _."}
                  </p>
                </div>

                <label className="block">
                  <span className={labelClass}>Nombre para mostrar</span>
                  <input
                    type="text"
                    autoComplete="name"
                    placeholder="Tu nombre"
                    value={displayName}
                    disabled={busy}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      clearError();
                    }}
                    aria-invalid={errorField === "displayName"}
                    className={cn(fieldClass, errorField === "displayName" && "border-destructive/50")}
                  />
                </label>
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-[12px] border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-destructive">
              {error}
            </p>
          )}

          {checking && <HumanCheck action={checkAction} onToken={onToken} onCancel={() => finishCheck(null)} />}

          <div className="mt-6 flex gap-2.5">
            {mode === "register" && step === 2 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setStep(1);
                  setError(null);
                  setErrorField(null);
                }}
                className="inline-flex h-12 items-center gap-1.5 rounded-[14px] border border-white/10 bg-white/[0.04] px-4 text-[14px] font-medium text-foreground transition-colors hover:bg-white/[0.08] disabled:opacity-50"
              >
                <ArrowLeft className="size-4" /> Atrás
              </button>
            )}
            <button
              type="submit"
              disabled={busy || (mode === "register" && step === 2 && (usernameStatus === "taken" || usernameStatus === "checking"))}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-foreground px-5 text-[15px] font-semibold text-background transition-transform active:scale-[0.985] disabled:opacity-45"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {checking ? "Esperando verificación…" : mode === "login" ? "Entrando…" : "Creando cuenta…"}
                </>
              ) : mode === "login" ? (
                "Iniciar sesión"
              ) : step === 1 ? (
                "Continuar"
              ) : (
                "Crear cuenta"
              )}
            </button>
          </div>
        </form>

        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          {mode === "login" ? (
            <>
              ¿Aún no tienes cuenta?{" "}
              <button type="button" onClick={() => selectMode("register")} className="font-semibold text-foreground underline-offset-4 hover:underline">
                Crea una
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{" "}
              <button type="button" onClick={() => selectMode("login")} className="font-semibold text-foreground underline-offset-4 hover:underline">
                Inicia sesión
              </button>
            </>
          )}
        </p>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground/50">
          Al continuar aceptas los{" "}
          <a href="https://tryliner.fun/legal/terms-of-service" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-muted-foreground">
            términos
          </a>{" "}
          y la{" "}
          <a href="https://tryliner.fun/legal/privacy-policy" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-muted-foreground">
            política de privacidad
          </a>{" "}
          de Liner.
        </p>
      </section>
    </div>
  );
}
