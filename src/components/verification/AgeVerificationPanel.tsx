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
  "h-11 w-full rounded-[11px] border border-foreground/10 bg-foreground/[0.045] px-3 text-[14px] text-foreground outline-none transition focus:border-foreground/25 disabled:opacity-50";

export function AgeVerificationPanel({
  profile,
  compact = false,
}: {
  profile: Profile | null;
  compact?: boolean;
}) {
  const { locale, t } = useI18n();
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
          <span className="block text-[13.5px] font-semibold">{t("verify.verifiedTitle")}</span>
          <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
            {profile.country_code
              ? t("verify.verifiedMeta", {
                  country: countryName(profile.country_code, locale),
                  minAge: minSocialAge(profile.country_code),
                })
              : t("verify.verifiedPlain")}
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
      setError(t("verify.errorCountry"));
      return;
    }
    if (!birthDate) {
      setError(t("verify.errorBirthDate"));
      return;
    }
    if (birthDate > today) {
      setError(t("verify.errorFuture"));
      return;
    }
    setPending(true);
    try {
      const result = await verifyAge(birthDate, country);
      if (result.eligible) {
        toast.success(t("verify.success"));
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
      const message = cause instanceof Error ? cause.message : "";
      setError(message || t("verify.errorGeneric"));
    } finally {
      setPending(false);
    }
  };

  const showBlocked = !editing && (blocked || isUnderage);

  if (showBlocked) {
    const info = blocked ?? {
      age: declaredAge ?? 0,
      minAge: declaredMin,
      country: profile?.country_code ? countryName(profile.country_code, locale) : "—",
    };
    return (
      <div className={compact ? "" : "mx-auto max-w-2xl"}>
        <div className="rounded-[18px] border border-foreground/[0.08] bg-foreground/[0.025] p-5">
          <span className="flex size-11 items-center justify-center rounded-[13px] bg-foreground/[0.06] text-muted-foreground">
            <CalendarDays className="size-5" />
          </span>
          <h2 className="mt-4 text-[19px] font-bold tracking-[-0.02em]">
            {t("verify.blockedTitle")}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {t("verify.blockedText", {
              age: info.age,
              country: info.country,
              minAge: info.minAge,
            })}
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground/70">
            {t("verify.blockedHint")}{" "}
            <a
              href="/age"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-foreground"
            >
              {t("verify.agePolicy")}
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
            className="mt-4 inline-flex h-10 items-center justify-center rounded-[10px] border border-foreground/10 bg-foreground/[0.05] px-4 text-[12.5px] font-semibold transition-colors hover:bg-foreground/[0.09]"
          >
            {t("verify.fix")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={compact ? "" : "mx-auto max-w-2xl"}>
      <div className="rounded-[18px] border border-foreground/[0.08] bg-foreground/[0.025] p-5 md:p-6">
        <span className="flex size-11 items-center justify-center rounded-[13px] bg-accent/10 text-accent">
          <ShieldCheck className="size-5" />
        </span>
        <h2 className="mt-4 text-[20px] font-bold tracking-[-0.025em]">{t("verify.title")}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          {t("verify.intro")}
        </p>
        <form onSubmit={submit} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-muted-foreground">
              {t("verify.country")}
            </span>
            <select
              value={country}
              disabled={pending}
              onChange={(event) => {
                setCountry(event.target.value);
                setError("");
              }}
              className={fieldClass}
            >
              <option value="">{t("verify.countryPlaceholder")}</option>
              {countries.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-muted-foreground">
              {t("verify.birthDate")}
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
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-headline px-4 text-[13.5px] font-semibold text-background transition-transform active:scale-[0.99] disabled:opacity-45 sm:w-auto"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              {t("verify.submit")}
            </button>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground/65">
              {t("verify.privacyNote")}{" "}
              <a
                href="/age"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-foreground"
              >
                {t("verify.agePolicy")}
              </a>{" "}
              ·{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-foreground"
              >
                {t("verify.privacyPolicy")}
              </a>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
