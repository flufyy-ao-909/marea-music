import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, Check, Loader2, ShieldCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import type { Profile } from "@/lib/social/feed";
import { verifyAge } from "@/lib/verification/api";
import {
  ageFromBirthDate,
  countryName,
  minSocialAge,
  sortedCountries,
} from "@/lib/verification/age";

const fieldClass =
  "h-11 w-full rounded-[11px] border border-white/10 bg-white/[0.045] px-3 text-[14px] text-foreground outline-none transition focus:border-white/25 disabled:opacity-50";

export function AgeVerificationPanel({
  profile,
  compact = false,
}: {
  profile: Profile | null;
  compact?: boolean;
}) {
  const { locale } = useI18n();
  const qc = useQueryClient();
  const countries = useMemo(() => sortedCountries(locale), [locale]);
  const declaredAge = profile?.birth_date ? ageFromBirthDate(profile.birth_date) : null;
  const declaredMin = minSocialAge(profile?.country_code);
  const isUnderage = Boolean(
    profile?.birth_date &&
    !profile.age_verified_at &&
    declaredAge !== null &&
    declaredAge < declaredMin,
  );

  const [country, setCountry] = useState(profile?.country_code ?? "");
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "");
  const [editing, setEditing] = useState(!isUnderage);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState<{ age: number; minAge: number; country: string } | null>(
    null,
  );
  const today = new Date().toISOString().slice(0, 10);

  if (profile?.age_verified_at) {
    return (
      <div className="flex items-start gap-3 rounded-[14px] border border-accent/20 bg-accent/[0.06] px-4 py-3.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent/10 text-accent">
          <ShieldCheck className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold">Edad verificada</span>
          <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
            Funciones sociales desbloqueadas
            {profile.country_code
              ? ` · ${countryName(profile.country_code, locale)} (mínimo ${minSocialAge(profile.country_code)} años)`
              : ""}
            .
          </span>
        </span>
        <Check className="mt-1 size-4 shrink-0 text-accent" />
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (!country) {
      setError("Elige tu país.");
      return;
    }
    if (!birthDate) {
      setError("Indica tu fecha de nacimiento.");
      return;
    }
    if (birthDate > today) {
      setError("La fecha de nacimiento no puede estar en el futuro.");
      return;
    }
    setPending(true);
    try {
      const result = await verifyAge(birthDate, country);
      if (result.eligible) {
        toast.success("Edad verificada. Ya puedes usar las funciones sociales.");
        setEditing(true);
        void qc.invalidateQueries({ queryKey: ["social"] });
        return;
      }
      const age = result.age ?? ageFromBirthDate(birthDate);
      const minAge = result.min_age ?? minSocialAge(country);
      setBlocked({ age, minAge, country: countryName(country, locale) });
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ["social"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo verificar la edad.");
    } finally {
      setPending(false);
    }
  };

  const showBlocked = !editing && (blocked || isUnderage);

  if (showBlocked) {
    const info = blocked ?? {
      age: declaredAge ?? 0,
      minAge: declaredMin,
      country: profile?.country_code ? countryName(profile.country_code, locale) : "tu país",
    };
    return (
      <div className={compact ? "" : "mx-auto max-w-2xl"}>
        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.025] p-5">
          <span className="flex size-11 items-center justify-center rounded-[13px] bg-white/[0.06] text-muted-foreground">
            <CalendarDays className="size-5" />
          </span>
          <h2 className="mt-4 text-[19px] font-bold tracking-[-0.02em]">
            Funciones sociales bloqueadas
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            Con los datos que indicaste tienes {info.age} años y en {info.country} la edad mínima
            para usar las funciones sociales es {info.minAge} años. Puedes seguir escuchando música
            y usando tu biblioteca; las funciones sociales se desbloquearán cuando cumplas esa edad.
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground/70">
            Si te equivocaste al escribir tu fecha o tu país, puedes corregirlo. Consulta la{" "}
            <a
              href="/age"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-foreground"
            >
              Política de edad
            </a>
            .
          </p>
          <button
            type="button"
            onClick={() => {
              setBlocked(null);
              setError("");
              setEditing(true);
            }}
            className="mt-4 inline-flex h-10 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.05] px-4 text-[12.5px] font-semibold transition-colors hover:bg-white/[0.09]"
          >
            Corregir fecha o país
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={compact ? "" : "mx-auto max-w-2xl"}>
      <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.025] p-5 md:p-6">
        <span className="flex size-11 items-center justify-center rounded-[13px] bg-accent/10 text-accent">
          <ShieldCheck className="size-5" />
        </span>
        <h2 className="mt-4 text-[20px] font-bold tracking-[-0.025em]">
          Verifica tu edad para usar las funciones sociales
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          El feed, los mensajes, las listas compartidas, las invitaciones, las misiones, las subidas
          y tu perfil público solo están disponibles a partir de la edad mínima de tu país. Escuchar
          música sigue abierto para todas las edades.
        </p>
        <form onSubmit={submit} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-muted-foreground">País</span>
            <select
              value={country}
              disabled={pending}
              onChange={(event) => {
                setCountry(event.target.value);
                setError("");
              }}
              className={fieldClass}
            >
              <option value="">Elige tu país</option>
              {countries.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-muted-foreground">
              Fecha de nacimiento
            </span>
            <input
              type="date"
              value={birthDate}
              max={today}
              min="1900-01-01"
              disabled={pending}
              onChange={(event) => {
                setBirthDate(event.target.value);
                setError("");
              }}
              className={fieldClass}
            />
          </label>

          {error && (
            <p className="sm:col-span-2 rounded-[11px] border border-destructive/25 bg-destructive/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-destructive-foreground">
              {error}
            </p>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-headline px-4 text-[13.5px] font-semibold text-[#111308] transition-transform active:scale-[0.99] disabled:opacity-45 sm:w-auto"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Verificar edad
            </button>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground/65">
              Marea no pide documentos, selfies ni datos biométricos. Solo guardamos tu fecha de
              nacimiento, tu país y la fecha en que verificaste la edad, según la{" "}
              <a
                href="/age"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-foreground"
              >
                Política de edad
              </a>{" "}
              y la{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-foreground"
              >
                Política de privacidad
              </a>
              .
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
