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
  "group flex h-10 items-center gap-3 rounded-[11px] px-3 text-[14px] font-medium text-muted-foreground outline-none transition-colors hover:bg-white/[0.05] hover:text-foreground focus-visible:bg-white/[0.06]";

export function Sidebar({ session }: { session: LinerSession }) {
  const { data: playlists } = usePlaylists();
  const user = session?.user ?? {};
  const name = user.displayName || user.username || user.email || "Tu cuenta";
  return (
    <aside className="hidden w-[248px] shrink-0 flex-col border-r border-white/[0.06] px-3 pb-4 pt-5 md:flex">
      <Link to="/" className="mb-6 flex items-center gap-2.5 rounded-[12px] px-2 py-1 outline-none">
        <img src="/liner-icon.png" alt="" className="size-8 rounded-[9px] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.9)]" />
        <span className="text-[18px] font-semibold tracking-[-0.02em]">
          Liner <span className="text-white/45">Web</span>
        </span>
        <span className="ml-auto rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
          beta
        </span>
      </Link>

      <nav className="space-y-0.5" aria-label="Principal">
        {NAV.map(({ to, label, Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact }}
            className={itemClass}
            activeProps={{ className: "bg-white/[0.08] !text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]" }}
          >
            <Icon className="size-[19px] transition-colors group-hover:text-foreground" />
            {label}
          </Link>
        ))}
      </nav>

      <p className="mt-7 px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
        Tu biblioteca
      </p>
      <div className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <Link
          to="/library/liked"
          className={cn(itemClass, "h-12 px-2")}
          activeProps={{ className: "bg-white/[0.08] !text-foreground" }}
        >
          <span className="flex size-9 items-center justify-center rounded-[9px] bg-gradient-to-br from-accent to-[oklch(0.46_0.2_305)] shadow-[0_8px_18px_-8px_oklch(0.66_0.23_25)]">
            <Heart className="size-4 fill-white text-white" />
          </span>
          <span className="truncate">Me gusta</span>
        </Link>
        {playlists?.map((playlist) => (
          <Link
            key={playlist.id}
            to="/playlist/$id"
            params={{ id: playlist.id }}
            className={cn(itemClass, "h-12 px-2")}
            activeProps={{ className: "bg-white/[0.08] !text-foreground" }}
          >
            {playlist.coverUrls?.[0] ? (
              <Cover src={mediaUrl(playlist.coverUrls[0])} className="size-9 rounded-[9px]" />
            ) : (
              <span className="flex size-9 items-center justify-center rounded-[9px] border border-white/[0.06] bg-white/[0.04]">
                <ListMusic className="size-4 text-muted-foreground" />
              </span>
            )}
            <span className="truncate">{playlist.title}</span>
          </Link>
        ))}
        {playlists && !playlists.length && (
          <p className="px-3 py-2 text-[12px] leading-relaxed text-muted-foreground/60">
            Crea una lista desde Biblioteca.
          </p>
        )}
      </div>

      <Link
        to="/settings"
        className="mt-3 flex items-center gap-3 rounded-[13px] border border-white/[0.06] bg-white/[0.03] p-2.5 transition-colors hover:bg-white/[0.06]"
      >
        <Cover src={user.avatarUrl ?? undefined} round className="size-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">{name}</span>
          {user.username && <span className="block truncate text-[11px] text-muted-foreground">@{user.username}</span>}
        </span>
        <Settings className="size-4 text-muted-foreground" />
      </Link>
    </aside>
  );
}

export function BottomNav() {
  return (
    <div
      className="relative z-20 px-2 pt-1 md:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 8px)" }}
    >
      <nav
        className="flex items-center gap-1 rounded-[20px] border border-white/[0.08] bg-[#141417]/90 p-1.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-2xl"
        aria-label="Navegación principal"
      >
        {NAV.map(({ to, label, Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact }}
            className="group flex flex-1 flex-col items-center gap-1 rounded-[15px] py-1.5 text-[10px] font-semibold text-muted-foreground outline-none transition-colors active:scale-[0.97]"
            activeProps={{ className: "bg-white/[0.08] !text-foreground [&_svg]:text-accent" }}
          >
            <Icon className="size-[21px] transition-transform group-active:scale-90" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
