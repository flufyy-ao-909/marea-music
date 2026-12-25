import { useState } from "react";
import { LogOut, Loader2, ScrollText } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { signOut } from "@/lib/auth/actions";
import { useT } from "@/lib/i18n";
import { acceptLegal } from "@/lib/verification/api";
import { LEGAL_VERSION } from "@/lib/verification/age";

// Shown when an account (Discord sign-in or a pre-existing account) has not
// accepted the Terms and the Privacy Policy yet. Nothing else renders until
// the user accepts.
export function LegalConsentGate() {
  const t = useT();
  const qc = useQueryClient();
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (pending) return;
    if (!accepted) {
      setError(t("legalGate.errorCheck"));
      return;
    }
    setPending(true);
    setError("");
    try {
      await acceptLegal(LEGAL_VERSION);
      toast.success(t("legalGate.success"));
      void qc.invalidateQueries({ queryKey: ["social"] });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setError(message || t("legalGate.errorGeneric"));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-x-hidden px-4 py-10">
      <div aria-hidden className="marea-backdrop absolute inset-0" />
      <div className="relative w-full max-w-[520px] rounded-[24px] border border-foreground/[0.08] bg-card/92 p-7 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-9">
        <span className="flex size-14 items-center justify-center rounded-[17px] bg-accent/10 text-accent">
          <ScrollText className="size-7" />
        </span>
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
          {t("legalGate.kicker")}
        </p>
        <h1 className="mt-2 text-[26px] font-bold tracking-[-0.03em]">{t("legalGate.title")}</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
          {t("legalGate.intro")}
        </p>

        <div className="mt-5 rounded-[14px] border border-foreground/[0.08] bg-foreground/[0.03] p-4">
          <label className="flex items-start gap-3 text-[13px] leading-relaxed">
            <input
              type="checkbox"
              checked={accepted}
              disabled={pending}
              onChange={(event) => {
                setAccepted(event.target.checked);
                setError("");
              }}
              className="mt-0.5 size-4 shrink-0 accent-[#c9dd93]"
            />
            <span>{t("legalGate.accept")}</span>
          </label>
          <p className="mt-2 pl-7 text-[11.5px] leading-relaxed text-muted-foreground/70">
            <a
              href="/terms"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {t("legal.terms")}
            </a>{" "}
            ·{" "}
            <a
              href="/privacy"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {t("legal.privacy")}
            </a>{" "}
            ·{" "}
            <a
              href="/age"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {t("legal.age")}
            </a>
          </p>
        </div>

        {error && (
          <p className="mt-4 rounded-[12px] border border-destructive/25 bg-destructive/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-destructive-foreground">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={pending}
          className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-headline text-[13.5px] font-semibold text-background transition-transform active:scale-[0.99] disabled:opacity-45"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {t("legalGate.submit")}
        </button>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground/55">
          {t("legalGate.footnote")}{" "}
          <a
            href="/age"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-foreground"
          >
            {t("legal.age")}
          </a>
          .
        </p>

        <button
          type="button"
          onClick={() => void signOut()}
          disabled={pending}
          className="mx-auto mt-4 flex items-center gap-1.5 text-[11.5px] text-muted-foreground/60 underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-40"
        >
          <LogOut className="size-3" />
          {t("legalGate.switchAccount")}
        </button>
      </div>
    </main>
  );
}
