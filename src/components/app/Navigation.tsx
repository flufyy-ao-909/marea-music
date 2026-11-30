import { Link } from "@tanstack/react-router";
import {
  Compass,
  Heart,
  Home,
  Library,
  ListMusic,
  MessageSquare,
  Radio,
  Rss,
  Search,
  Settings,
  Target,
  Upload,
} from "lucide-react";
import { Cover } from "./Cover";
import { usePlaylists } from "@/lib/library/queries";
import { mediaUrl } from "@/lib/music/model";
import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const NAV: readonly {
  to: "/" | "/search" | "/library" | "/feed" | "/missions" | "/messages" | "/settings";
  label: MessageKey;
  Icon: typeof Home;
  exact: boolean;
}[] = [
  { to: "/", label: "nav.home", Icon: Home, exact: true },
  { to: "/search", label: "nav.search", Icon: Search, exact: false },
  { to: "/library", label: "nav.library", Icon: Library, exact: false },
  { to: "/feed", label: "nav.feed", Icon: Rss, exact: false },
  { to: "/missions", label: "nav.missions", Icon: Target, exact: false },
  { to: "/messages", label: "nav.messages", Icon: MessageSquare, exact: false },
  { to: "/settings", label: "nav.settings", Icon: Settings, exact: false },
];

function RailTip({ children }: { children: string }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-[7px] border border-white/10 bg-[#191b16] px-2 py-1 text-[11px] font-medium text-white/85 opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

export function Sidebar() {
  const t = useT();
  const { data: playlists } = usePlaylists();
  const saves = playlists?.slice(0, 4) ?? [];

  return (
    <aside className="relative z-20 hidden w-[54px] shrink-0 flex-col items-center border-r border-white/[0.055] bg-[#080908]/50 py-4 backdrop-blur-xl md:flex">
      <Link
        to="/"
        aria-label={t("nav.home")}
        className="group relative mb-5 flex size-9 items-center justify-center rounded-[9px] outline-none focus-visible:ring-2 focus-visible:ring-headline"
      >
        <img
          src="/marea-icon.png"
          alt=""
          className="size-10 rounded-[10px] transition-transform duration-200 group-hover:scale-105"
        />
        <RailTip>Marea</RailTip>
      </Link>

      <nav className="flex flex-col items-center gap-1" aria-label={t("nav.main")}>
        {NAV.map(({ to, label, Icon, exact }) => {
          const name = t(label);
          return (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact }}
              aria-label={name}
              className="group rail-button outline-none focus-visible:ring-2 focus-visible:ring-headline"
              activeProps={{
                className:
                  "!bg-white/[0.09] !text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
              }}
            >
              <Icon className="size-[18px]" />
              <RailTip>{name}</RailTip>
            </Link>
          );
        })}
      </nav>

      <div className="my-3.5 h-px w-7 bg-white/[0.08]" />

      <div className="mb-3 flex flex-col items-center gap-1">
        <Link
          to="/radio"
          aria-label="Radios"
          className="group rail-button outline-none focus-visible:ring-2 focus-visible:ring-headline"
          activeProps={{
            className: "!bg-white/[0.09] !text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
          }}
        >
          <Radio className="size-[18px]" />
          <RailTip>Radios</RailTip>
        </Link>
        <Link
          to="/uploads"
          aria-label="Subidas"
          className="group rail-button outline-none focus-visible:ring-2 focus-visible:ring-headline"
          activeProps={{
            className: "!bg-white/[0.09] !text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
          }}
        >
          <Upload className="size-[18px]" />
          <RailTip>Subidas</RailTip>
        </Link>
      </div>

      <div className="flex flex-col items-center gap-1">
        <Link
          to="/library/liked"
          aria-label={t("nav.liked")}
          className="group relative flex size-9 items-center justify-center overflow-hidden rounded-[8px] bg-[linear-gradient(145deg,#9a8cf0,#5c4bb5_55%,#3d2f84)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)] outline-none transition-transform hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-headline"
        >
          <Heart className="size-4 fill-current" />
          <RailTip>{t("nav.liked")}</RailTip>
        </Link>

        {saves.length > 0 && (
          <div className="mt-2 flex flex-col items-center">
            {saves.map((playlist) => (
              <Link
                key={playlist.id}
                to="/playlist/$id"
                params={{ id: playlist.id }}
                aria-label={playlist.title}
                className="group relative -mt-1.5 block rounded-[6px] ring-2 ring-[#0a0b09] transition-transform first:mt-0 hover:z-10 hover:-translate-y-0.5"
              >
                {playlist.coverUrls?.[0] ? (
                  <Cover
                    src={mediaUrl(playlist.coverUrls[0])}
                    alt={playlist.title}
                    className="size-[27px] rounded-[5px]"
                  />
                ) : (
                  <span className="flex size-[27px] items-center justify-center rounded-[5px] bg-[#1a1c17]">
                    <ListMusic className="size-3.5 text-white/55" />
                  </span>
                )}
                <RailTip>{playlist.title}</RailTip>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="mt-auto flex flex-col items-center pt-4">
        <Link
          to="/archivo"
          aria-label="El archivo"
          className="group rail-button opacity-40 outline-none transition-opacity hover:opacity-100 focus-visible:opacity-100"
          activeProps={{ className: "!opacity-100 !bg-white/[0.09] !text-white" }}
        >
          <Compass className="size-[17px]" />
          <RailTip>El archivo</RailTip>
        </Link>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const t = useT();
  return (
    <div
      className="relative z-20 shrink-0 border-t border-white/[0.06] bg-[#080908] md:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 6px)" }}
    >
      <nav
        className="flex items-stretch justify-around px-2 pb-1 pt-1.5"
        aria-label={t("nav.main")}
      >
        {NAV.map(({ to, label, Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact }}
            className="group flex flex-1 flex-col items-center gap-1 rounded-[10px] py-1 text-[9.5px] font-medium text-white/40 outline-none transition-colors active:scale-[0.97]"
            activeProps={{ className: "!text-headline [&_svg]:text-headline" }}
          >
            <Icon className="size-[20px]" />
            {t(label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
