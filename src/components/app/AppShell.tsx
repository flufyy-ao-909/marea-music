import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LoginCard } from "@/components/auth/LoginCard";
import { CommunityGate } from "@/components/auth/CommunityGate";
import { Sidebar, BottomNav } from "./Navigation";
import { MiniPlayer } from "./MiniPlayer";
import { FullscreenPlayer } from "./FullscreenPlayer";
import { EqualizerDialog } from "./Equalizer";
import { AddToPlaylistDialog } from "./AddToPlaylistDialog";
import { PageBackdrop } from "./Backdrop";
import { useAuth } from "@/lib/auth/use-auth";
import { userFromSupabase } from "@/lib/auth/user";
import { authConfig } from "@/lib/auth/config";
import { checkDiscordMembership } from "@/lib/auth/actions";
import { setActiveLibraryUser } from "@/lib/library/store";
import { loadPlayerPrefs } from "@/lib/player/store";
import { loadLyricsStyle } from "@/lib/player/lyrics-style";
import { player } from "@/lib/player/engine";

export function AppShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const { ready: authReady, session, user } = useAuth();
  const mareaUser = userFromSupabase(user);
  const qc = useQueryClient();
  const hadSession = useRef(false);
  const [discordState, setDiscordState] = useState<
    "unknown" | "checking" | "member" | "not_member"
  >("unknown");
  const [membershipAttempt, setMembershipAttempt] = useState(0);

  useEffect(() => {
    loadPlayerPrefs();
    loadLyricsStyle();
    // Remove the previous session key if it is still around. Marea has its own
    // Supabase session and inventory.
    try {
      localStorage.removeItem("liner_auth_session");
    } catch {
      // Storage can be unavailable in private mode.
    }
    setReady(true);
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

  // Discord sign-ins can be limited to members of Marea's server when a guild ID
  // is configured. Email and Google sessions have no provider token, so they are
  // not checked here; a future phase can link Discord to require it for everyone.
  useEffect(() => {
    if (!session || !authConfig.discordGuildId) {
      setDiscordState("unknown");
      return;
    }
    if (session.user.app_metadata.provider !== "discord") {
      setDiscordState("unknown");
      return;
    }
    let active = true;
    setDiscordState("checking");
    void checkDiscordMembership(session.provider_token).then((isMember) => {
      if (!active) return;
      setDiscordState(isMember === false ? "not_member" : isMember === true ? "member" : "unknown");
    });
    return () => {
      active = false;
    };
  }, [membershipAttempt, session]);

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

  if (session && discordState === "not_member") {
    return <CommunityGate onRecheck={() => setMembershipAttempt((value) => value + 1)} />;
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
      </main>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <PageBackdrop />
      <div className="relative flex min-h-0 flex-1">
        <Sidebar user={mareaUser} />
        <div className="relative flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)] md:pt-0">
          <main
            id="main"
            className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-10"
          >
            {children}
          </main>
        </div>
      </div>
      <div className="relative z-30 shrink-0">
        <MiniPlayer />
        <BottomNav />
      </div>
      <FullscreenPlayer />
      <EqualizerDialog />
      <AddToPlaylistDialog />
    </div>
  );
}
