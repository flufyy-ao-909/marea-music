import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { registerPopup, requestPopup, releasePopup, subscribePopups, currentPopup } from "@/lib/popups/queue";
import { toast } from "sonner";
import {
  installState,
  isAppInstalled,
  promptInstall,
  subscribeInstall,
  type InstallState,
} from "@/lib/pwa-install";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "marea:install-prompt-shown";

function hasShown(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markShown(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Private mode: best effort.
  }
}

const COPY: Record<InstallState, { title: string; text: string }> = {
  installed: {
    title: "Marea está instalada",
    text: "Ya la tienes en la pantalla de inicio de este dispositivo.",
  },
  available: {
    title: "Instala Marea",
    text: "Un toque y se abre a pantalla completa, como una app.",
  },
  ios: {
    title: "Añade Marea a tu pantalla de inicio",
    text: "En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio».",
  },
  manual: {
    title: "Instala Marea",
    text: "Abre el menú del navegador (⋮) y elige «Instalar aplicación» o «Añadir a pantalla de inicio».",
  },
};

export function InstallAppPrompt() {
  const state = useSyncExternalStore(
    subscribeInstall,
    installState,
    () => "manual" as InstallState,
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestedRef = useRef(false);

  useEffect(() => {
    registerPopup("install", 3);
  }, []);

  const current = useSyncExternalStore(subscribePopups, currentPopup, () => null);
  useEffect(() => {
    if (current === "install") setOpen(true);
    else setOpen(false);
  }, [current]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isAppInstalled()) return;
    if (hasShown()) return;
    const timer = window.setTimeout(() => {
      if (isAppInstalled()) return;
      if (hasShown()) return;
      if (requestedRef.current) return;
      requestedRef.current = true;
      markShown();
      requestPopup("install");
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isAppInstalled() && open) {
      releasePopup("install");
      setOpen(false);
    }
  }, [open, state]);

  if (!open || state === "installed") return null;

  const copy = COPY[state];

  const close = () => {
    releasePopup("install");
    setOpen(false);
  };

  const run = async () => {
    if (state === "available") {
      setBusy(true);
      try {
        const outcome = await promptInstall();
        if (outcome === "accepted") {
          toast.success("Instalando Marea…");
          close();
        } else if (outcome === "dismissed") {
          close();
        } else {
          toast.info("Abre el menú del navegador y elige «Instalar aplicación».");
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    toast.info(
      state === "ios"
        ? "Compartir → «Añadir a pantalla de inicio»"
        : "Menú del navegador → «Instalar aplicación»",
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-4 sm:items-center"
    >
      <div className="w-full max-w-sm rounded-[20px] border border-white/[0.08] bg-[#0f120f] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-white/[0.06]">
              <Smartphone className="size-5 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">{copy.title}</span>
              <span className="block text-[12.5px] text-muted-foreground">
                {copy.text}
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

        {state === "ios" && (
          <ol className="mt-4 space-y-2 text-[13px] text-muted-foreground">
            <li>1. Toca el botón Compartir en Safari.</li>
            <li>2. Elige «Añadir a pantalla de inicio».</li>
            <li>3. Confirma con «Añadir».</li>
          </ol>
        )}

        <div className="mt-5 flex items-center gap-2">
          {state !== "ios" && (
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {busy ? "…" : state === "available" ? "Instalar" : "Cómo instalar"}
              <Download className="size-4" />
            </button>
          )}
          {state === "ios" && (
            <button
              type="button"
              onClick={close}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Entendido
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className={cn(
              "inline-flex h-10 items-center justify-center rounded-[12px] border border-white/[0.08] px-4 text-[14px] text-muted-foreground transition-colors hover:bg-white/[0.04]",
              state === "ios" ? "flex-1" : "",
            )}
          >
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}
