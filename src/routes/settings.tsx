import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AudioLines,
  ExternalLink,
  Gift,
  Languages,
  LockKeyhole,
  LogOut,
  MessageCircle,
  MicVocal,
  Music4,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/app/UserAvatar";
import { LyricsStyleButton } from "@/components/app/LyricsStyleMenu";
import { Switch } from "@/components/ui/switch";
import { signOut, linkDiscord } from "@/lib/auth/actions";
import { getSupabase } from "@/lib/auth/client";
import { useAuth } from "@/lib/auth/use-auth";
import { discordIdentity, userFromSupabase } from "@/lib/auth/user";
import { useMyAvatar } from "@/lib/social/feed-queries";
import { setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { getTheme, setTheme, type Theme } from "@/lib/theme";
import { pageHead } from "@/lib/head";
import { ProfileEditor } from "@/components/settings/ProfileEditor";
import { ImportFavoritesDialog } from "@/components/settings/ImportFavoritesDialog";
import { InstallRow } from "@/components/settings/InstallRow";
import { LibraryUploadRow } from "@/components/settings/LibraryUploadRow";
import { useInviteStats } from "@/lib/social/invites-queries";
import { linkDiscordAccount } from "@/lib/social/invites";
import { useMyProfile } from "@/lib/social/feed-queries";
import { AgeVerificationPanel } from "@/components/verification/AgeVerificationPanel";
import { cn } from "@/lib/utils";
import { LOCALES, useI18n, useT, type Locale } from "@/lib/i18n";

export const Route = createFileRoute("/settings")({
  head: pageHead("Ajustes"),
  component: Settings,
});

const row =
  "flex w-full items-center justify-between gap-4 rounded-[15px] px-4 py-3.5 text-left transition-colors hover:bg-white/[0.045]";

function LockedSocial({ text }: { text: string }) {
  const t = useT();
  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06] text-muted-foreground">
        <ShieldCheck className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium">{t("verify.blockedTitle")}</span>
        <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
          {text}
        </span>
      </span>
    </div>
  );
}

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
  const { locale, setLocale, t } = useI18n();
  const { user } = useAuth();
  const account = userFromSupabase(user);
  const autoplay = usePlayer((s) => s.autoplay);
  const qc = useQueryClient();
  const invites = useInviteStats();
  const profile = useMyProfile();
  const socialVerified = Boolean(profile.data?.age_verified_at);
  const [signingOut, setSigningOut] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() =>
    typeof window === "undefined" ? "dark" : getTheme(),
  );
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
    const linkedId = query.get("discord_id") ?? "";
    const linkedName = query.get("discord_username") ?? "";
    if ((result === "joined" || result === "already") && /^[0-9]{5,25}$/.test(linkedId)) {
      void linkDiscordAccount(linkedId, linkedName)
        .then(async () => {
          void qc.invalidateQueries({ queryKey: ["social"] });
          void qc.invalidateQueries({ queryKey: ["library"] });
          toast.success("Cuenta de Discord vinculada y verificada");
          // Link the Supabase identity too, so this account can later sign in
          // with Discord even if it was created with email and password.
          if (!discordIdentity(user)) {
            try {
              await linkDiscord(`${window.location.origin}/settings?discord_linked=1`);
            } catch (error: unknown) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : "No se pudo vincular el inicio de sesión con Discord.",
              );
            }
          }
        })
        .catch((error: unknown) => {
          toast.error(
            error instanceof Error ? error.message : "No se pudo vincular la cuenta de Discord.",
          );
        });
    }
    query.delete("discord_id");
    query.delete("discord_username");
    if (result === "joined") {
      toast.success(t("settings.discordConnected"));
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
  }, [qc, t]);

  // Finish a Supabase identity-linking redirect started from the Discord flow.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = new URLSearchParams(window.location.search);
    if (!query.get("discord_linked")) return;
    toast.success("Inicio de sesión con Discord vinculado");
    query.delete("discord_linked");
    const search = query.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
  }, []);

  // Accounts created with email that already verified Discord can also sign in
  // with Discord once their Supabase identity is linked.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!user || discordIdentity(user)) return;
    if (!profile.data?.verified_at && !profile.data?.discord_username) return;
    try {
      if (window.sessionStorage.getItem("marea:discord-identity-link-attempted") === "1") return;
      window.sessionStorage.setItem("marea:discord-identity-link-attempted", "1");
    } catch {
      // Private mode: best effort.
    }
    void linkDiscord(`${window.location.origin}/settings?discord_linked=1`).catch(
      (error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo vincular el inicio de sesión con Discord.",
        );
      },
    );
  }, [user, profile.data?.verified_at, profile.data?.discord_username]);

  const name =
    account?.displayName || account?.username || account?.email || t("settings.yourAccount");
  const avatar = useMyAvatar();

  const changePassword = async () => {
    if (newPassword.length < 8) {
      toast.error(t("settings.passwordTooShort"));
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await getSupabase().auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      toast.success(t("settings.passwordUpdated"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.passwordError"));
    } finally {
      setSavingPassword(false);
    }
  };

  const connectDiscord = () => {
    // The Worker owns the OAuth callback so it can add the account to the guild
    // right after the user authorizes it, without an invite link.
    window.location.href = "/api/discord/join";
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
      <h1 className="px-1 text-[28px] font-bold tracking-[-0.03em] md:text-[36px]">
        {t("settings.title")}
      </h1>

      <div className="relative mt-5 overflow-hidden rounded-[22px] border border-white/[0.08] bg-gradient-to-br from-accent/20 via-white/[0.04] to-transparent p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 size-52 rounded-full bg-accent/15 blur-3xl"
        />
        <div className="relative flex items-center gap-4">
          <UserAvatar
            src={avatar}
            name={name}
            className="size-16 shrink-0 text-[22px] shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[18px] font-bold tracking-[-0.02em]">{name}</p>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              {account?.email || t("settings.accountOf")}
            </p>
          </div>
          <span className="hidden rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/55 sm:block">
            Marea
          </span>
        </div>
      </div>

      <Group title="Apariencia">
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Sparkles className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">Tema oscuro</span>
              <span className="block text-[12px] text-muted-foreground">
                Alterna entre claro y oscuro.
              </span>
            </span>
          </span>
          <Switch
            checked={theme === "dark"}
            onCheckedChange={(value) => {
              const next: Theme = value ? "dark" : "light";
              setThemeState(next);
              setTheme(next);
            }}
            aria-label="Tema oscuro"
          />
        </div>
      </Group>

      <Group title={t("settings.language")}>
        <label className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Languages className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.language")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.languageHint")}
              </span>
            </span>
          </span>
          <select
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
            aria-label={t("settings.language")}
            className="h-9 rounded-[8px] border border-white/10 bg-[#14170f] px-2 text-[13px] text-foreground outline-none transition-colors hover:border-white/20 focus:border-white/30"
          >
            {LOCALES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </Group>

      <Group title={t("settings.ageGroup")}>
        <div className="px-4 py-4">
          {profile.data ? (
            <AgeVerificationPanel profile={profile.data} compact />
          ) : (
            <p className="text-[12.5px] text-muted-foreground">{t("settings.loadingProfile")}</p>
          )}
        </div>
      </Group>

      <Group title={t("settings.profile")}>
        {socialVerified ? <ProfileEditor /> : <LockedSocial text={t("verify.lockedProfile")} />}
      </Group>

      <Group title={t("settings.taste")}>
        <button type="button" onClick={() => setUi({ tasteOpen: true })} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <AudioLines className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.taste")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.tasteText")}
              </span>
            </span>
          </span>
          <span className="shrink-0 text-[12px] font-semibold text-accent">
            {t("settings.tasteOpen")}
          </span>
        </button>
      </Group>

      <Group title={t("settings.yourMusic")}>
        <button type="button" onClick={() => setImportOpen(true)} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Music4 className="size-4 text-accent" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.importFavorites")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.importFavoritesText")}
              </span>
            </span>
          </span>
          <span className="shrink-0 text-[12px] font-semibold text-accent">
            {t("settings.open")}
          </span>
        </button>
      </Group>

      <Group title={t("settings.playback")}>
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <Sparkles className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.autoplay")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.autoplayText")}
              </span>
            </span>
          </span>
          <Switch
            checked={autoplay}
            onCheckedChange={(value) => setPlayerState({ autoplay: value })}
            aria-label={t("settings.autoplay")}
          />
        </div>
        <div className="mx-4 h-px bg-white/[0.05]" />
        <button type="button" onClick={() => setUi({ equalizerOpen: true })} className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.equalizer")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.equalizerText")}
              </span>
            </span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Group>

      <Group title={t("settings.lyricsGroup")}>
        <div className={row}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <MicVocal className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[14px] font-medium">{t("settings.lyricsStyle")}</span>
              <span className="block text-[12px] text-muted-foreground">
                {t("settings.lyricsStyleText")}
              </span>
            </span>
          </span>
          <LyricsStyleButton compact />
        </div>
      </Group>

      <Group title={t("settings.app")}>
        <InstallRow />
        <div className="mx-4 h-px bg-white/[0.05]" />
        <LibraryUploadRow />
      </Group>

      <Group title={t("settings.community")}>
        {!socialVerified ? (
          <LockedSocial text={t("verify.lockedCommunity")} />
        ) : (
          <>
            {profile.data?.verified_at || discord || inDiscord ? (
              <div className={row}>
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent/10 text-accent">
                    <ShieldCheck className="size-4" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-medium">{t("settings.verified")}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {profile.data?.discord_username || discord?.username
                        ? `@${profile.data?.discord_username || discord?.username} · `
                        : ""}
                      {t("settings.discordLinked")}
                    </span>
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-accent">✓</span>
              </div>
            ) : (
              <button type="button" onClick={() => connectDiscord()} className={row}>
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
                    <MessageCircle className="size-4 text-accent" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-medium">
                      {t("settings.verifyDiscord")}
                    </span>
                    <span className="block text-[12px] text-muted-foreground">
                      {t("settings.verifyDiscordText")}
                    </span>
                  </span>
                </span>
                <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
              </button>
            )}
            <div className="mx-4 h-px bg-white/[0.05]" />
            <Link to="/invite" className={row}>
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
                  <Gift className="size-4 text-[#f5c26b]" />
                </span>
                <span>
                  <span className="block text-[14px] font-medium">{t("settings.invites")}</span>
                  <span className="block text-[12px] text-muted-foreground">
                    {invites.data?.count
                      ? t("settings.invitesCount", { count: invites.data.count })
                      : t("settings.invitesHint")}
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-[12px] font-semibold text-accent">
                {t("settings.view")}
              </span>
            </Link>
          </>
        )}
      </Group>

      <Group title={t("settings.security")}>
        <div className="px-4 py-3.5">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
              <LockKeyhole className="size-4 text-muted-foreground" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">{t("settings.changePassword")}</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {t("settings.changePasswordText")}
              </span>
            </span>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder={t("settings.newPassword")}
              className="h-10 min-w-0 flex-1 rounded-[9px] border border-white/10 bg-white/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-white/25"
            />
            <button
              type="button"
              onClick={() => void changePassword()}
              disabled={savingPassword || newPassword.length < 8}
              className="inline-flex h-10 items-center justify-center rounded-[9px] bg-white/[0.09] px-3.5 text-[12px] font-semibold transition-colors hover:bg-white/[0.14] disabled:opacity-40"
            >
              {savingPassword ? t("common.saving") : t("common.save")}
            </button>
          </div>
        </div>
      </Group>

      <Group title={t("settings.account")}>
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
              {signingOut ? t("settings.signingOut") : t("settings.signOut")}
            </span>
          </span>
        </button>
      </Group>

      <ImportFavoritesDialog open={importOpen} onClose={() => setImportOpen(false)} />

      <div className="mt-8 px-1 text-[11px] leading-relaxed text-muted-foreground/50">
        <p>{t("settings.beta")}</p>
        <p className="mt-1">{t("settings.footer")}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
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
      </div>
    </div>
  );
}
