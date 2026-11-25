import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut, SlidersHorizontal } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { Switch } from "@/components/ui/switch";
import { logout } from "@/lib/liner/api";
import { onSessionChange, readSession, type LinerUser } from "@/lib/liner/session";
import { setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi } from "@/lib/ui-state";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/settings")({ head: pageHead("Ajustes"), component: Settings });

function Settings() {
  const [user, setUser] = useState<LinerUser | null>(null);
  const autoplay = usePlayer((s) => s.autoplay);
  useEffect(() => {
    const sync = () => setUser(readSession()?.user ?? null);
    sync();
    return onSessionChange(sync);
  }, []);
  const name = user?.displayName || user?.username || user?.email || "Tu cuenta";
  const row = "flex items-center justify-between gap-4 rounded-[14px] bg-fill p-4";
  return (
    <div className="max-w-xl space-y-3 px-5 pb-8 pt-8 md:px-8">
      <h1 className="pb-2 text-[30px] font-bold tracking-tight md:text-[38px]">Ajustes</h1>
      <div className={row}>
        <div className="flex min-w-0 items-center gap-3">
          <Cover src={user?.avatarUrl ?? undefined} round className="size-12" />
          <div className="min-w-0"><p className="truncate font-semibold">{name}</p>{user?.username && <p className="truncate text-[13px] text-muted-foreground">@{user.username}</p>}</div>
        </div>
        <button type="button" onClick={() => void logout()} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-background/40 px-3 text-[14px] font-medium hover:bg-fill-hover"><LogOut className="size-4" /> Cerrar sesión</button>
      </div>
      <button type="button" onClick={() => setUi({ equalizerOpen: true })} className={`${row} w-full text-left hover:bg-fill-hover`}>
        <span className="flex items-center gap-3"><SlidersHorizontal className="size-5" /><span><span className="block font-medium">Ecualizador</span><span className="block text-[13px] text-muted-foreground">10 bandas, presets y ajustes propios</span></span></span>
      </button>
      <div className={row}>
        <span><span className="block font-medium">Reproducción automática</span><span className="block text-[13px] text-muted-foreground">Al acabar la cola, sigue con canciones parecidas.</span></span>
        <Switch checked={autoplay} onCheckedChange={(v) => setPlayerState({ autoplay: v })} aria-label="Reproducción automática" />
      </div>
    </div>
  );
}
