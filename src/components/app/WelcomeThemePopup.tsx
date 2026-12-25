import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "@/lib/auth/use-auth";
import { useMyProfile } from "@/lib/social/feed-queries";
import { applyTheme, getTheme, setTheme, type Theme } from "@/lib/theme";
import { registerPopup, requestPopup, releasePopup, subscribePopups, currentPopup } from "@/lib/popups/queue";
import { cn } from "@/lib/utils";

export function WelcomeThemePopup() {
  const { user } = useAuth();
  const profile = useMyProfile();
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const [open, setOpen] = useState(false);
  const requestedRef = useRef(false);

  const recentAccount = Boolean(
    profile.data && Date.now() - Date.parse(profile.data.created_at) < 30 * 24 * 60 * 60 * 1000,
  );

  useEffect(() => {
    registerPopup("welcome-theme", 10);
  }, []);

  const current = useSyncExternalStore(subscribePopups, currentPopup, () => null);
  useEffect(() => {
    if (current === "welcome-theme") setOpen(true);
    else setOpen(false);
  }, [current]);

  useEffect(() => {
    if (!user?.id) return;
    if (!profile.data) return;
    if (!recentAccount) return;
    try {
      if (window.localStorage.getItem(`marea:welcome-shown:${user.id}`) === "1") return;
    } catch {
      // Private mode: best effort.
    }
    if (requestedRef.current) return;
    requestedRef.current = true;
    requestPopup("welcome-theme");
  }, [user?.id, profile.data, recentAccount]);

  if (!open || !user?.id) return null;

  const finish = () => {
    setTheme(theme);
    applyTheme(theme);
    try {
      window.localStorage.setItem(`marea:welcome-shown:${user.id}`, "1");
    } catch {
      // Private mode: best effort.
    }
    releasePopup("welcome-theme");
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Elige el tema de Marea"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-sm rounded-[20px] border border-white/[0.08] bg-[#0f120f] p-5 shadow-2xl dark:bg-[#0f120f]">
        <p className="text-[18px] font-semibold">Bienvenido a Marea</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Elige cómo quieres ver la app. Puedes cambiarlo después en Ajustes.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setThemeState("light");
              applyTheme("light");
            }}
            className={cn(
              "flex h-20 flex-col items-center justify-center gap-2 rounded-[14px] border text-[13px] font-medium transition-colors",
              theme === "light"
                ? "border-primary bg-primary/10 text-foreground"
                : "border-white/[0.08] text-muted-foreground hover:bg-white/[0.04]",
            )}
          >
            <Sun className="size-5" />
            Claro
          </button>
          <button
            type="button"
            onClick={() => {
              setThemeState("dark");
              applyTheme("dark");
            }}
            className={cn(
              "flex h-20 flex-col items-center justify-center gap-2 rounded-[14px] border text-[13px] font-medium transition-colors",
              theme === "dark"
                ? "border-primary bg-primary/10 text-foreground"
                : "border-white/[0.08] text-muted-foreground hover:bg-white/[0.04]",
            )}
          >
            <Moon className="size-5" />
            Oscuro
          </button>
        </div>
        <button
          type="button"
          onClick={finish}
          className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}