import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LoginCard } from "@/components/liner/LoginCard";
import { Sidebar, BottomNav } from "./Navigation";
import { MiniPlayer } from "./MiniPlayer";
import { FullscreenPlayer } from "./FullscreenPlayer";
import { EqualizerDialog } from "./Equalizer";
import { AddToPlaylistDialog } from "./AddToPlaylistDialog";
import { PageBackdrop } from "./Backdrop";
import { getMe } from "@/lib/liner/api";
import { onSessionChange, readSession, writeSession, type LinerSession } from "@/lib/liner/session";
import { loadPlayerPrefs, usePlayer } from "@/lib/player/store";
import { loadLyricsStyle } from "@/lib/player/lyrics-style";
import { player } from "@/lib/player/engine";

export function AppShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<LinerSession | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    loadPlayerPrefs();
    loadLyricsStyle();
    const sync = () => {
      const next = readSession();
      setSession((prev) => {
        if (prev && !next) {
          qc.clear();
          player().stopAll();
        }
        return next;
      });
    };
    sync();
    setReady(true);
    return onSessionChange(sync);
  }, [qc]);

  const token = session?.accessToken;
  useEffect(() => {
    if (!token) return;
    getMe()
      .then((user) => {
        const current = readSession();
        if (current) writeSession({ ...current, user: { ...(current.user ?? {}), ...user } });
      })
      .catch(() => undefined);
  }, [token]);

  // Space toggles play/pause like the desktop app (outside text fields).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.code !== "Space" || t?.closest("input, textarea, [contenteditable], button, [role=slider]")) return;
      e.preventDefault();
      player().toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready) return <div className="min-h-dvh bg-background" />;

  if (!session) {
    return (
      <main className="relative flex min-h-dvh items-start justify-center overflow-x-hidden overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),24px)] sm:items-center sm:px-6 sm:py-12">
        <div aria-hidden className="liner-backdrop absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute -left-40 top-1/4 size-[420px] rounded-full bg-accent/12 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute -right-40 bottom-1/4 size-[420px] rounded-full bg-[oklch(0.5_0.08_150)]/12 blur-[120px]" />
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
        <Sidebar session={session} />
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
