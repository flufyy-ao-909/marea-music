import { useEffect, useRef } from "react";
import { humanCheckUrl, LINER_API, type HumanCheckAction } from "@/lib/liner/api";

interface CheckMessage {
  source?: string;
  action?: string;
  type?: "token" | "error" | "expired";
  token?: string;
}

// Shows Liner's own human-check page and waits for its token.
export function HumanCheck({
  action = "login",
  onToken,
  onCancel,
}: {
  action?: HumanCheckAction;
  onToken: (token: string) => void;
  onCancel: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const origin = new URL(LINER_API).origin;
    const onMessage = (e: MessageEvent<CheckMessage>) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data;
      if (d?.source !== "liner-turnstile" || d.action !== action) return;
      if (d.type === "token" && d.token) onToken(d.token);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [action, onToken]);

  return (
    <div className="mt-5 rounded-xl bg-fill p-4">
      <p className="text-sm text-muted-foreground">Confirma que eres una persona para continuar.</p>
      <iframe
        ref={frame}
        src={humanCheckUrl(action)}
        title="Verificación humana"
        scrolling="no"
        className="mx-auto mt-3 block h-[88px] w-full max-w-[320px] border-0 bg-transparent"
      />
      <button
        type="button"
        onClick={onCancel}
        className="mt-2 text-xs text-muted-foreground underline-offset-4 hover:underline"
      >
        Cancelar
      </button>
    </div>
  );
}
