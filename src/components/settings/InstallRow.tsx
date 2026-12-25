import { useSyncExternalStore, useState } from "react";
import { Check, Download, Share, Smartphone } from "lucide-react";
import { toast } from "sonner";
import {
  installState,
  promptInstall,
  subscribeInstall,
  type InstallState,
} from "@/lib/pwa-install";

const COPY: Record<InstallState, { title: string; text: string }> = {
  installed: {
    title: "Marea está instalada",
    text: "Ya la tienes en la pantalla de inicio de este dispositivo.",
  },
  available: {
    title: "Instálala en tu móvil",
    text: "Un toque y se abre a pantalla completa, como una app.",
  },
  ios: {
    title: "Añádela a la pantalla de inicio",
    text: "En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio».",
  },
  manual: {
    title: "Instálala en tu móvil",
    text: "Abre el menú del navegador (⋮) y elige «Instalar aplicación» o «Añadir a pantalla de inicio».",
  },
};

export function InstallRow() {
  const state = useSyncExternalStore(
    subscribeInstall,
    installState,
    () => "manual" as InstallState,
  );
  const [busy, setBusy] = useState(false);
  const copy = COPY[state];
  const installed = state === "installed";

  const run = async () => {
    if (installed) {
      toast.success("Marea ya está instalada en este dispositivo.");
      return;
    }
    if (state === "available") {
      setBusy(true);
      try {
        const outcome = await promptInstall();
        if (outcome === "accepted") toast.success("Instalando Marea…");
        else if (outcome === "unavailable") {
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
    <button
      type="button"
      onClick={() => void run()}
      disabled={busy || installed}
      className="flex w-full items-center justify-between gap-4 rounded-[15px] px-4 py-3.5 text-left transition-colors hover:bg-foreground/[0.045] disabled:cursor-default"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={
            installed
              ? "flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent/15 text-accent"
              : "flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-foreground/[0.06]"
          }
        >
          <Smartphone className="size-4 text-muted-foreground" />
        </span>
        <span>
          <span className="block text-[14px] font-medium">{copy.title}</span>
          <span className="block text-[12px] text-muted-foreground">{copy.text}</span>
        </span>
      </span>
      {installed ? (
        <Check className="size-4 shrink-0 text-accent" />
      ) : state === "ios" ? (
        <Share className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <Download className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  );
}
