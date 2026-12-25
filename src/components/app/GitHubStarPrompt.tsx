import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Github, Star, X } from "lucide-react";
import { registerPopup, requestPopup, releasePopup, subscribePopups, currentPopup } from "@/lib/popups/queue";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "marea:github-star-prompt-date";
const GITHUB_URL = "https://github.com/flufyy-ao-909/marea-music";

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

export function GitHubStarPrompt() {
  const [open, setOpen] = useState(false);
  const requestedRef = useRef(false);

  useEffect(() => {
    registerPopup("github-star", 1);
  }, []);

  const current = useSyncExternalStore(subscribePopups, currentPopup, () => null);
  useEffect(() => {
    if (current === "github-star") setOpen(true);
    else setOpen(false);
  }, [current]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (lastShown() === today()) return;
    const timer = window.setTimeout(() => {
      if (lastShown() === today()) return;
      if (requestedRef.current) return;
      requestedRef.current = true;
      markShown();
      requestPopup("github-star");
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  if (!open) return null;

  const close = () => {
    releasePopup("github-star");
    setOpen(false);
  };
  const star = () => {
    window.open(GITHUB_URL, "_blank", "noopener,noreferrer");
    close();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dar estrella a Marea en GitHub"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-4 sm:items-center"
    >
      <div className="w-full max-w-sm rounded-[20px] border border-white/[0.08] bg-[#0f120f] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-white/[0.06]">
              <Github className="size-5 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">
                ¿Te gusta Marea?
              </span>
              <span className="block text-[12.5px] text-muted-foreground">
                Dale una estrella en GitHub y ayuda a que más gente la descubra.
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
            onClick={star}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Dar estrella
            <Star className="size-4" />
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
