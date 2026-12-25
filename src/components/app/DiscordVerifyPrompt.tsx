import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MessageCircle, X } from "lucide-react";
import { registerPopup, requestPopup, releasePopup, subscribePopups, currentPopup } from "@/lib/popups/queue";
import { useAuth } from "@/lib/auth/use-auth";
import { userFromSupabase, discordIdentity } from "@/lib/auth/user";
import { useMyProfile } from "@/lib/social/feed-queries";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "marea:discord-verify-prompt-date";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function lastShown(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function markShown(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, today());
  } catch {
    // Private mode: best effort.
  }
}

function readInDiscord(): boolean {
  try {
    return window.localStorage.getItem("marea:discord-member") === "1";
  } catch {
    return false;
  }
}

export function DiscordVerifyPrompt() {
  const { session, user } = useAuth();
  const profile = useMyProfile();
  const discord = discordIdentity(user);
  const [inDiscord, setInDiscord] = useState<boolean>(() => readInDiscord());
  const [open, setOpen] = useState(false);
  const requestedRef = useRef(false);

  const verified = Boolean(
    profile.data?.verified_at || profile.data?.discord_username || discord || inDiscord,
  );

  useEffect(() => {
    registerPopup("discord-verify", 2);
  }, []);

  const current = useSyncExternalStore(subscribePopups, currentPopup, () => null);
  useEffect(() => {
    if (current === "discord-verify") setOpen(true);
    else setOpen(false);
  }, [current]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!session || !user) return;
    if (!profile.data) return;
    if (verified) return;
    if (lastShown() === today()) return;
    const timer = window.setTimeout(() => {
      if (lastShown() === today()) return;
      if (verified) return;
      if (requestedRef.current) return;
      requestedRef.current = true;
      markShown();
      requestPopup("discord-verify");
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [session, user, profile.data, verified]);

  // Keep local flag in sync when the URL callback lands on /settings.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = new URLSearchParams(window.location.search);
    const result = query.get("discord");
    if (result === "joined" || result === "already") {
      setInDiscord(true);
      try {
        window.localStorage.setItem("marea:discord-member", "1");
      } catch {
        // Private mode.
      }
    }
  }, []);

  if (!open) return null;

  const close = () => {
    releasePopup("discord-verify");
    setOpen(false);
  };
  const verify = () => {
    releasePopup("discord-verify");
    window.location.href = "/api/discord/join";
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Verificar con Discord"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-4 sm:items-center"
    >
      <div className="w-full max-w-sm rounded-[20px] border border-white/[0.08] bg-[#0f120f] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-white/[0.06]">
              <MessageCircle className="size-5 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">
                Verifica tu cuenta con Discord
              </span>
              <span className="block text-[12.5px] text-muted-foreground">
                Únete al servidor de Marea y obtén el rol verificado.
              </span>
            </span>
          </span>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={verify}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Verificar con Discord
            <MessageCircle className="size-4" />
          </button>
          <button
            type="button"
            onClick={close}
            className={cn(
              "inline-flex h-10 items-center justify-center rounded-[12px] border border-white/[0.08] px-4 text-[14px] text-muted-foreground transition-colors hover:bg-white/[0.04]",
            )}
          >
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}
