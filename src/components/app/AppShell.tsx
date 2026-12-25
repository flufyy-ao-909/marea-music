import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LoginCard } from "@/components/auth/LoginCard";
import { CommunityGate } from "@/components/auth/CommunityGate";
import { LegalConsentGate } from "@/components/auth/LegalConsentGate";
import { UsernameGate } from "@/components/auth/UsernameGate";
import { isAutomaticUsername, usernameGateDone } from "@/lib/auth/username";
import { useMyProfile } from "@/lib/social/feed-queries";
import { Sidebar, BottomNav } from "./Navigation";
import { TastePicker } from "./TastePicker";
import { MiniPlayer } from "./MiniPlayer";
import { FullscreenPlayer } from "./FullscreenPlayer";
import { EqualizerDialog } from "./Equalizer";
import { AddToPlaylistDialog } from "./AddToPlaylistDialog";
import { InstallAppPrompt } from "./InstallAppPrompt";
import { GitHubStarPrompt } from "./GitHubStarPrompt";
import { DiscordVerifyPrompt } from "./DiscordVerifyPrompt";
import { WelcomeThemePopup } from "./WelcomeThemePopup";
import { PageBackdrop } from "./Backdrop";
import { useAuth } from "@/lib/auth/use-auth";
import { lastOAuthProvider } from "@/lib/auth/actions";
import { discordIdentity, userFromSupabase } from "@/lib/auth/user";
import { joinDiscord } from "@/lib/community/community";
import { setActiveLibraryUser } from "@/lib/library/store";
import { currentTrack, loadPlayerPrefs, usePlayer } from "@/lib/player/store";
import { fetchLyrics, LYRICS_STALE_MS, lyricsQueryKey } from "@/lib/lyrics/client";
import { useTaste } from "@/lib/library/queries";
import { setUi, useUi } from "@/lib/ui-state";
import { loadLocale } from "@/lib/i18n";
import { applyTheme, getTheme } from "@/lib/theme";
import { loadLyricsStyle } from "@/lib/player/lyrics-style";
import { player } from "@/lib/player/engine";
import { useCloudSync } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { useClaimInvite } from "@/lib/social/invites-queries";
import { LEGAL_VERSION } from "@/lib/verification/age";

export function AppShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const { ready: authReady, session, user, providerToken } = useAuth();
  const mareaUser = userFromSupabase(user);
  const qc = useQueryClient();
  const hadSession = useRef(false);
  const discord = discordIdentity(user);
  const providerTokenRef = useRef<string | null>(null);
  const providerTokenUserRef = useRef<string | null>(null);
  const currentUserId = user?.id ?? null;
  const taste = useTaste();
  const tasteOpen = useUi((s) => s.tasteOpen);
  const [tasteDismissed, setTasteDismissed] = useState(false);
  const needsTaste = Boolean(session && mareaUser && taste.data && !taste.data.done);
  const [communityState, setCommunityState] = useState<
    "idle" | "joining" | "joined" | "failed" | "not_configured"
  >("idle");
  const [communityMessage, setCommunityMessage] = useState<string | null>(null);
  const [membershipAttempt, setMembershipAttempt] = useState(0);
  const profile = useMyProfile();
  const socialReady = Boolean(profile.data?.age_verified_at);
  const [usernameDone, setUsernameDone] = useState(false);
  const playingTrack = usePlayer((s) => currentTrack(s));
  useCloudSync();

  // Warm the lyrics of the current song while it plays so the lyrics panel
  // opens with the sheet already there. The delay keeps it from competing with
  // the audio request that starts the track.
  useEffect(() => {
    if (!session || !playingTrack) return;
    const timer = window.setTimeout(() => {
      void qc.prefetchQuery({
        queryKey: lyricsQueryKey(playingTrack),
        queryFn: () => fetchLyrics(playingTrack),
        staleTime: LYRICS_STALE_MS,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [qc, session, playingTrack]);

  useEffect(() => {
    applyTheme(getTheme());
  }, []);

  useEffect(() => {
    setUsernameDone(user?.id ? usernameGateDone(user.id) : false);
  }, [user?.id]);

  // A brand-new account signs in with a username generated from the provider
  // data; it has to choose a real one before it can use the app. Older accounts
  // keep their username so nobody gets stopped after the first month.
  const recentAccount = Boolean(
    profile.data && Date.now() - Date.parse(profile.data.created_at) < 30 * 24 * 60 * 60 * 1000,
  );
  const needsUsername = Boolean(
    session &&
    user &&
    profile.data &&
    recentAccount &&
    !usernameDone &&
    isAutomaticUsername(profile.data.username, user),
  );

  const claimInvite = useClaimInvite();
  const inviteClaimed = useRef(false);

  // An invite link keeps its code until the person has an account.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (!code) return;
    try {
      window.localStorage.setItem("marea:pending-invite", code);
    } catch {
      // Private mode: the code is only remembered for this session.
    }
    params.delete("invite");
    const search = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
  }, []);

  useEffect(() => {
    if (!session || !user?.id || !socialReady || inviteClaimed.current) return;
    let code = "";
    try {
      code = window.localStorage.getItem("marea:pending-invite") ?? "";
    } catch {
      code = "";
    }
    if (!code) return;
    inviteClaimed.current = true;
    claimInvite.mutate(code, {
      onSettled: () => {
        try {
          window.localStorage.removeItem("marea:pending-invite");
        } catch {
          // Nothing else to clean up.
        }
      },
    });
  }, [claimInvite, session, socialReady, user?.id]);

  useEffect(() => {
    if (providerTokenUserRef.current !== currentUserId) {
      providerTokenUserRef.current = currentUserId;
      providerTokenRef.current = providerToken;
      return;
    }
    if (providerToken) providerTokenRef.current = providerToken;
  }, [currentUserId, providerToken]);

  useEffect(() => {
    let active = true;
    void loadLocale().finally(() => {
      if (!active) return;
      loadPlayerPrefs();
      loadLyricsStyle();
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setActiveLibraryUser(user?.id ?? null);
    // Child queries can run before this effect on the first authenticated render.
    // Refetch them once the active local-library user is known.
    if (user?.id) void qc.invalidateQueries({ queryKey: ["library"] });
    if (session) {
      hadSession.current = true;
      return;
    }
    if (hadSession.current) {
      hadSession.current = false;
      qc.clear();
      player().stopAll();
    }
  }, [qc, session, user]);

  // Discord sign-in obtains a one-time OAuth access token. The server bot verifies
  // that token and adds the user to the configured guild with `guilds.join`.
  // Email sign-ins have no Discord token and simply skip this step.
  useEffect(() => {
    if (!providerToken) return;
    const token = providerTokenRef.current;
    if (!token || !discord?.id) {
      setCommunityState("idle");
      setCommunityMessage(null);
      return;
    }
    // A token from another provider must never be sent to Discord. The marker is set when
    // the user starts Discord OAuth and survives the redirect.
    if (lastOAuthProvider() !== "discord") {
      setCommunityState("idle");
      setCommunityMessage(null);
      return;
    }
    const requestUserId = currentUserId;
    setCommunityState("joining");
    setCommunityMessage(null);
    void joinDiscord(token).then((result) => {
      if (!user?.id || user.id !== requestUserId) return;
      if (result.status === "not_configured") {
        setCommunityState("not_configured");
        return;
      }
      if (result.ok) {
        setCommunityState("joined");
        if (result.status === "joined") {
          toast.success("El bot te ha añadido al Discord de Marea");
        }
        return;
      }
      setCommunityState("failed");
      setCommunityMessage(result.message ?? "No se pudo completar la verificación.");
    });
  }, [currentUserId, discord?.id, membershipAttempt, providerToken, user?.id]);

  // Space toggles play/pause like the desktop app (outside text fields).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.code !== "Space" ||
        target?.closest("input, textarea, [contenteditable], button, [role=slider]")
      ) {
        return;
      }
      event.preventDefault();
      player().toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready || !authReady) return <div className="min-h-dvh bg-background" />;

  if (session && mareaUser && profile.isPending) {
    return <div className="min-h-dvh bg-background" />;
  }

  if (session && mareaUser && profile.data) {
    const legalAccepted = Boolean(
      profile.data.terms_accepted_at &&
      profile.data.privacy_accepted_at &&
      profile.data.terms_version === LEGAL_VERSION &&
      profile.data.privacy_version === LEGAL_VERSION,
    );
    if (!legalAccepted) return <LegalConsentGate />;
  }

  if (session && communityState === "failed") {
    return (
      <CommunityGate
        message={communityMessage}
        onRecheck={() => setMembershipAttempt((value) => value + 1)}
      />
    );
  }

  if (!session || !mareaUser) {
    return (
      <main className="relative flex min-h-dvh items-start justify-center overflow-x-hidden overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),24px)] sm:items-center sm:px-6 sm:py-12">
        <div aria-hidden className="marea-backdrop absolute inset-0" />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-40 top-1/4 size-[420px] rounded-full bg-accent/12 blur-[120px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 bottom-1/4 size-[420px] rounded-full bg-[oklch(0.5_0.08_150)]/12 blur-[120px]"
        />
        <div className="relative w-full max-w-[980px]">
          <LoginCard />
        </div>
        <InstallAppPrompt />
        <GitHubStarPrompt />
      </main>
    );
  }

  return (
    <div className="safe-x relative flex h-dvh flex-col overflow-hidden">
      <PageBackdrop />
      <div className="relative flex min-h-0 flex-1">
        <Sidebar />
        <div className="relative flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)] md:pt-0">
          <main
            id="main"
            className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-10"
          >
            {children}
          </main>
        </div>
      </div>
      <div
        className={cn(
          "relative z-30 shrink-0 overflow-hidden rounded-t-[22px]",
          playingTrack && "marea-liquid",
        )}
      >
        <MiniPlayer />
        <BottomNav glass={!playingTrack} />
      </div>
      <FullscreenPlayer />
      <EqualizerDialog />
      <AddToPlaylistDialog />
      <InstallAppPrompt />
      <GitHubStarPrompt />
      <DiscordVerifyPrompt />
      <WelcomeThemePopup />
      {(tasteOpen || (needsTaste && !tasteDismissed)) && (
        <TastePicker
          onClose={() => {
            setTasteDismissed(true);
            setUi({ tasteOpen: false });
          }}
        />
      )}
      {needsUsername && profile.data && user && (
        <UsernameGate
          user={user}
          current={profile.data.username}
          onDone={() => setUsernameDone(true)}
        />
      )}
    </div>
  );
}
