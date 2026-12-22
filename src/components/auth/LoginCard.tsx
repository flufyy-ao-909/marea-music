import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AudioLines,
  ExternalLink,
  Eye,
  EyeOff,
  Library,
  Loader2,
  LockKeyhole,
  Mail,
  MessageCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { getSupabase } from "@/lib/auth/client";
import { authConfig, authSetupMessage, isAuthConfigured } from "@/lib/auth/config";
import { signInWithSocial } from "@/lib/auth/actions";
import { useT } from "@/lib/i18n";
import { LEGAL_VERSION } from "@/lib/verification/age";
import { cn } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fieldClass =
  "h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.055] px-4 text-[16px] text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-white/25 focus:bg-white/[0.08] focus:ring-4 focus:ring-white/[0.04] disabled:opacity-60";
const labelClass = "mb-2 block text-[13px] font-medium text-muted-foreground";

type Mode = "login" | "register";
type Busy = "email" | "discord" | "reset" | null;

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[11px] border border-white/10 bg-white/[0.06] text-foreground [&_svg]:size-4">
        {icon}
      </span>
      <span>
        <span className="block text-[14px] font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
          {text}
        </span>
      </span>
    </li>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
      <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.2a18 18 0 0 0-5.6 0L8.6 3a19.8 19.8 0 0 0-4.9 1.5C1.9 8.1 1.2 11.7 1.6 15.3a20 20 0 0 0 6 3l1.2-1.7a12 12 0 0 1-1.9-.9l.4-.3a14 14 0 0 0 9.4 0l.4.3c-.6.4-1.2.6-1.9.9l1.2 1.7a20 20 0 0 0 6-3c.5-4.1-.8-7.7-2.1-10.9ZM8.7 13.2c-1.1 0-1.9-1-1.9-2.2 0-1.2.8-2.2 1.9-2.2 1.1 0 1.9 1 1.9 2.2 0 1.2-.8 2.2-1.9 2.2Zm6.6 0c-1.1 0-1.9-1-1.9-2.2 0-1.2.8-2.2 1.9-2.2 1.1 0 1.9 1 1.9 2.2 0 1.2-.8 2.2-1.9 2.2Z" />
    </svg>
  );
}

export function LoginCard() {
  const t = useT();
  const configured = isAuthConfigured();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const description =
      hash.get("error_description") ?? query.get("error_description") ?? query.get("error");
    if (description) setError(description.replace(/\+/g, " "));
  }, []);

  const clearMessages = () => {
    setError(null);
    setNotice(null);
  };

  const selectMode = (next: Mode) => {
    if (busy || next === mode) return;
    setMode(next);
    setPassword("");
    setConfirm("");
    setAcceptedLegal(false);
    clearMessages();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    clearMessages();
    if (!configured) {
      setError(authSetupMessage());
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError(t("login.invalidEmail"));
      return;
    }
    if (password.length < 8) {
      setError(t("settings.passwordTooShort"));
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError(t("login.mismatch"));
      return;
    }
    if (mode === "register" && !acceptedLegal) {
      setError(t("login.legalRequired"));
      return;
    }

    setBusy("email");
    try {
      if (mode === "login") {
        const { error: authError } = await getSupabase().auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (authError) throw authError;
        return;
      }

      const name = displayName.trim() || normalizedEmail.split("@")[0] || "oyente";
      const acceptedAt = new Date().toISOString();
      const { data, error: authError } = await getSupabase().auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            display_name: name,
            terms_version: LEGAL_VERSION,
            terms_accepted_at: acceptedAt,
            privacy_version: LEGAL_VERSION,
            privacy_accepted_at: acceptedAt,
          },
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (authError) throw authError;
      if (!data.session) {
        setNotice(t("login.confirmSent"));
        setMode("login");
        setPassword("");
        setConfirm("");
      }
    } catch (next) {
      setError(authMessage(next));
    } finally {
      setBusy(null);
    }
  };

  const social = async (provider: "discord") => {
    if (busy || !configured) return;
    clearMessages();
    setBusy(provider);
    try {
      await signInWithSocial(provider);
    } catch (next) {
      setError(authMessage(next));
      setBusy(null);
    }
  };

  const reset = async () => {
    if (busy || !configured) return;
    clearMessages();
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError(t("login.invalidEmail"));
      return;
    }
    setBusy("reset");
    try {
      const { error: authError } = await getSupabase().auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/settings`,
      });
      if (authError) throw authError;
      setNotice("Si ese correo tiene cuenta, te llegará un enlace para cambiar la contraseña.");
    } catch (next) {
      setError(authMessage(next));
    } finally {
      setBusy(null);
    }
  };

  const heading = mode === "login" ? t("login.welcome") : t("login.create");
  const subheading = mode === "login" ? t("login.welcomeText") : t("login.createText");

  return (
    <div className="relative w-full max-w-[980px] overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#0b0c0a]/88 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl md:grid md:grid-cols-[0.92fr_1.08fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] bg-gradient-to-br from-accent/12 via-[#14170f] to-[#0a0b09] p-10 md:flex md:flex-col md:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-accent/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 -left-16 size-72 rounded-full bg-[oklch(0.55_0.08_150)]/15 blur-3xl"
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <img src="/marea-icon.png" alt="" className="size-10 rounded-[12px] shadow-lg" />
            <span className="text-[19px] font-semibold tracking-tight">Marea</span>
          </div>
          <p className="mt-12 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
            {t("login.brandKicker")}
          </p>
          <h2 className="mt-3 max-w-[300px] text-[30px] font-bold leading-[1.08] tracking-[-0.03em]">
            {t("login.brandTitle1")}
            <br />
            {t("login.brandTitle2")}
          </h2>
          <p className="mt-4 max-w-[290px] text-[14px] leading-relaxed text-white/55">
            {t("login.brandText")}
          </p>
        </div>
        <ul className="relative mt-10 space-y-5">
          <Feature
            icon={<Sparkles />}
            title={t("login.feature1Title")}
            text={t("login.feature1Text")}
          />
          <Feature
            icon={<AudioLines />}
            title={t("login.feature2Title")}
            text={t("login.feature2Text")}
          />
          <Feature
            icon={<Library />}
            title={t("login.feature3Title")}
            text={t("login.feature3Text")}
          />
        </ul>
        <p className="relative mt-10 text-[11px] text-white/35">{t("login.footer")}</p>
      </aside>

      <section className="relative p-6 sm:p-9 md:p-10">
        <div className="mb-7 flex items-center gap-2.5 md:hidden">
          <img src="/marea-icon.png" alt="" className="size-9 rounded-[11px]" />
          <span className="text-[17px] font-semibold tracking-tight">Marea</span>
        </div>

        <div
          className="grid grid-cols-2 gap-1 rounded-[14px] bg-white/[0.05] p-1"
          role="tablist"
          aria-label="Acceso"
        >
          {(
            [
              { id: "login", label: t("login.tabLogin") },
              { id: "register", label: t("login.tabRegister") },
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
                  ? "bg-headline text-[#111308] shadow-sm"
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

        {!configured && (
          <div className="mt-5 rounded-[14px] border border-amber-300/20 bg-amber-300/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-amber-100/85">
            {authSetupMessage()}
          </div>
        )}

        <form onSubmit={submit} noValidate className="mt-6">
          <div className="space-y-4">
            <label className="block">
              <span className={labelClass}>{t("login.email")}</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="tu@correo.com"
                  value={email}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    clearMessages();
                  }}
                  className={cn(fieldClass, "pl-10")}
                />
              </div>
            </label>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-medium text-muted-foreground">
                  {t("login.password")}
                </span>
                <span className="text-[11px] text-muted-foreground/60">
                  {mode === "register" ? t("login.min8") : ""}
                </span>
              </div>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={t("login.password")}
                  value={password}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    clearMessages();
                  }}
                  className={cn(fieldClass, "pl-10 pr-12")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={t("login.password")}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-[18px]" />
                  ) : (
                    <Eye className="size-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <>
                <label className="block">
                  <span className={labelClass}>{t("login.repeat")}</span>
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={t("login.repeat")}
                    value={confirm}
                    disabled={Boolean(busy)}
                    onChange={(event) => {
                      setConfirm(event.target.value);
                      clearMessages();
                    }}
                    className={fieldClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>{t("login.displayName")}</span>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      autoComplete="nickname"
                      placeholder={t("login.displayNameHint")}
                      value={displayName}
                      maxLength={48}
                      disabled={Boolean(busy)}
                      onChange={(event) => {
                        setDisplayName(event.target.value);
                        clearMessages();
                      }}
                      className={cn(fieldClass, "pl-10")}
                    />
                  </div>
                </label>
                <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={acceptedLegal}
                    disabled={Boolean(busy)}
                    onChange={(event) => {
                      setAcceptedLegal(event.target.checked);
                      clearMessages();
                    }}
                    className="mt-0.5 size-4 shrink-0 accent-[#c9dd93]"
                  />
                  <span>
                    {t("login.legalAccept")}{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      {t("legal.terms")}
                    </a>{" "}
                    ·{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      {t("legal.privacy")}
                    </a>
                    .
                  </span>
                </label>
              </>
            )}
          </div>

          {error && (
            <p className="mt-4 rounded-[12px] border border-destructive/25 bg-destructive/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-destructive-foreground">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-4 rounded-[12px] border border-accent/20 bg-accent/[0.07] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-accent">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={Boolean(busy) || !configured}
            className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-headline text-[14px] font-semibold text-[#111308] transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy === "email" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : mode === "login" ? (
              t("login.enter")
            ) : (
              t("login.register")
            )}
          </button>

          {mode === "login" && (
            <button
              type="button"
              onClick={() => void reset()}
              disabled={Boolean(busy) || !configured}
              className="mt-3 text-[12.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-40"
            >
              {busy === "reset" ? t("login.sending") : t("login.forgot")}
            </button>
          )}
        </form>

        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-white/[0.07]" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
            {t("login.or")}
          </span>
          <span className="h-px flex-1 bg-white/[0.07]" />
        </div>

        <button
          type="button"
          onClick={() => void social("discord")}
          disabled={Boolean(busy) || !configured}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] border border-white/10 bg-white/[0.045] text-[13px] font-semibold transition-colors hover:bg-white/[0.08] disabled:opacity-45"
        >
          {busy === "discord" ? <Loader2 className="size-4 animate-spin" /> : <DiscordIcon />}
          Discord
        </button>

        {authConfig.discordInviteUrl && (
          <a
            href={authConfig.discordInviteUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex items-center justify-between gap-3 rounded-[12px] border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 text-[12.5px] text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
          >
            <span className="flex items-center gap-2.5">
              <MessageCircle className="size-4 text-accent" />
              Únete a la comunidad de Marea en Discord
            </span>
            <ExternalLink className="size-3.5 shrink-0" />
          </a>
        )}

        {mode === "register" && (
          <p className="mt-5 text-center text-[11.5px] leading-relaxed text-muted-foreground/60">
            {t("login.ageHint")}
          </p>
        )}

        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground/45">
          Marea · beta · Tu cuenta se guarda con Supabase Auth.
        </p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[11px] text-muted-foreground/60">
          <a
            href="/terms"
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {t("legal.terms")}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/privacy"
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {t("legal.privacy")}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/age"
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {t("legal.age")}
          </a>
        </p>
      </section>
    </div>
  );
}

function authMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/invalid login credentials/i.test(message)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(message)) return "Confirma tu correo antes de entrar.";
  if (/user already registered/i.test(message))
    return "Ese correo ya tiene una cuenta. Inicia sesión.";
  if (/password should be at least/i.test(message)) return "La contraseña es demasiado corta.";
  if (/provider is not enabled|unsupported provider/i.test(message)) {
    return "Ese método de acceso todavía no está activado en Supabase.";
  }
  if (/rate limit|too many requests/i.test(message))
    return "Demasiados intentos. Espera un momento.";
  return message || "No se pudo completar la operación. Inténtalo de nuevo.";
}
