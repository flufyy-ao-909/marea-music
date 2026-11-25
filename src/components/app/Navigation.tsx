import { Link } from "@tanstack/react-router";
import { Heart, Home, Library, ListMusic, Search, Settings } from "lucide-react";
import { Cover } from "./Cover";
import { usePlaylists } from "@/lib/liner/queries";
import { mediaUrl } from "@/lib/liner/model";
import type { LinerSession } from "@/lib/liner/session";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Inicio", Icon: Home, exact: true },
  { to: "/search", label: "Buscar", Icon: Search, exact: false },
  { to: "/library", label: "Biblioteca", Icon: Library, exact: false },
  { to: "/settings", label: "Ajustes", Icon: Settings, exact: false },
] as const;

const itemClass =
  "flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-fill hover:text-foreground";

export function Sidebar({ session }: { session: LinerSession }) {
  const { data: playlists } = usePlaylists();
  const u = session?.user ?? {};
  const name = u.displayName || u.username || u.email || "Tu cuenta";
  return (
    <aside className="hidden w-[232px] shrink-0 flex-col gap-1 px-3 pb-3 pt-4 md:flex">
      <Link to="/" className="mb-4 flex items-center gap-2.5 px-2">
        <img src="/liner-icon.png" alt="" className="size-[26px] rounded-[7px]" />
        <span className="text-[17px] font-semibold tracking-tight">Liner</span>
      </Link>
      {NAV.map(({ to, label, Icon, exact }) => (
        <Link key={to} to={to} activeOptions={{ exact }} className={itemClass} activeProps={{ className: "bg-fill !text-foreground" }}>
          <Icon className="size-[19px]" /> {label}
        </Link>
      ))}
      <p className="mt-6 px-3 pb-1 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">Tus listas</p>
      <div className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <Link to="/library/liked" className={cn(itemClass, "h-12 px-2")} activeProps={{ className: "bg-fill !text-foreground" }}>
          <span className="flex size-8 items-center justify-center rounded-[7px] bg-gradient-to-br from-accent to-[oklch(0.45_0.2_300)]"><Heart className="size-4 fill-white text-white" /></span>
          <span className="truncate">Me gusta</span>
        </Link>
        {playlists?.map((pl) => (
          <Link key={pl.id} to="/playlist/$id" params={{ id: pl.id }} className={cn(itemClass, "h-12 px-2")} activeProps={{ className: "bg-fill !text-foreground" }}>
            {pl.coverUrls?.[0] ? <Cover src={mediaUrl(pl.coverUrls[0])} className="size-8 rounded-[7px]" /> : <span className="flex size-8 items-center justify-center rounded-[7px] bg-fill"><ListMusic className="size-4" /></span>}
            <span className="truncate">{pl.title}</span>
          </Link>
        ))}
      </div>
      <Link to="/settings" className="mt-2 flex items-center gap-2.5 rounded-[12px] p-2 hover:bg-fill">
        <Cover src={u.avatarUrl ?? undefined} round className="size-8" />
        <span className="truncate text-[13px] font-medium">{name}</span>
      </Link>
    </aside>
  );
}

export function BottomNav() {
  return (
    <nav className="liner-glass flex border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Navegación principal">
      {NAV.map(({ to, label, Icon, exact }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact }}
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-muted-foreground"
          activeProps={{ className: "!text-foreground" }}
        >
          <Icon className="size-[22px]" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
