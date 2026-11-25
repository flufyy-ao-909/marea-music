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
import { player } from "@/lib/player/engine";

export function AppShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<LinerSession | null>(null);
  const qc = useQueryClient();
  const hasTrack = usePlayer((s) => s.index >= 0);

  useEffect(() => {
    loadPlayerPrefs();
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

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    getMe()
      .then((user) => {
        const current = readSession();
        if (current) writeSession({ ...current, user: { ...current.user, ...user } });
      })
      .catch(() => undefined);
  }, [userId]);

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
      <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
        <div aria-hidden className="liner-backdrop animate-drift absolute -inset-[10%]" />
        <div className="relative w-full max-w-sm">
          <LoginCard />
        </div>
      </main>
    );
  }

  return (
    <div className="relative flex h-dvh overflow-hidden">
      <PageBackdrop />
      <Sidebar session={session} />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <main id="main" className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden" style={{ paddingBottom: hasTrack ? 96 : 24 }}>
          {children}
        </main>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 md:static md:contents">
          <div className="md:pointer-events-none md:absolute md:inset-x-0 md:bottom-0">
            <MiniPlayer />
          </div>
        </div>
        <BottomNav />
      </div>
      <FullscreenPlayer />
      <EqualizerDialog />
      <AddToPlaylistDialog />
    </div>
  );
}
