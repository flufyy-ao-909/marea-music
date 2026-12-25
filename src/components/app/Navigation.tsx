import { Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import {
  ChatDotsOutlineIcon,
  CompassOutlineIcon,
  FeedOutlineIcon,
  HeartBoldIcon,
  HomeOutlineIcon,
  LibraryOutlineIcon,
  MagnifierOutlineIcon,
  PlaylistOutlineIcon,
  RadioOutlineIcon,
  SettingsOutlineIcon,
  TargetOutlineIcon,
  UploadOutlineIcon,
} from "@solar-icons/react";
import { Cover } from "./Cover";
import { usePlaylists } from "@/lib/library/queries";
import { mediaUrl } from "@/lib/music/model";
import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const NAV: readonly {
  to: "/" | "/search" | "/library" | "/feed" | "/missions" | "/messages" | "/settings";
  label: MessageKey;
  Icon: ComponentType<{ size?: number | string; className?: string }>;
  exact: boolean;
}[] = [
  { to: "/", label: "nav.home", Icon: HomeOutlineIcon, exact: true },
  { to: "/search", label: "nav.search", Icon: MagnifierOutlineIcon, exact: false },
  { to: "/library", label: "nav.library", Icon: LibraryOutlineIcon, exact: false },
  { to: "/feed", label: "nav.feed", Icon: FeedOutlineIcon, exact: false },
  { to: "/missions", label: "nav.missions", Icon: TargetOutlineIcon, exact: false },
  { to: "/messages", label: "nav.messages", Icon: ChatDotsOutlineIcon, exact: false },
  { to: "/settings", label: "nav.settings", Icon: SettingsOutlineIcon, exact: false },
];

function RailTip({ children }: { children: string }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-[7px] border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground/85 opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

export function Sidebar() {
  const t = useT();
  const { data: playlists } = usePlaylists();
  const saves = playlists?.slice(0, 4) ?? [];

  return (
    <aside className="relative z-20 hidden w-[48px] shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar/95 py-3 backdrop-blur-xl dark:bg-sidebar/60 md:flex">
      <Link
        to="/"
        aria-label={t("nav.home")}
        className="group relative mb-4 flex size-8 items-center justify-center rounded-[7px] outline-none focus-visible:ring-2 focus-visible:ring-headline"
      >
        <img
          src="/marea-icon.png"
          alt=""
          className="size-8 rounded-[8px] transition-transform duration-200 group-hover:scale-105"
        />
        <RailTip>Marea</RailTip>
      </Link>

      <nav className="flex flex-col items-center gap-0.5" aria-label={t("nav.main")}>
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
                className: "!bg-sidebar-accent !text-sidebar-accent-foreground",
              }}
            >
              <Icon size={17} />
              <RailTip>{name}</RailTip>
            </Link>
          );
        })}
      </nav>

      <div className="my-3 h-px w-6 bg-sidebar-border" />

      <div className="mb-2.5 flex flex-col items-center gap-0.5">
        <Link
          to="/radio"
          aria-label="Radios"
          className="group rail-button outline-none focus-visible:ring-2 focus-visible:ring-headline"
          activeProps={{
            className: "!bg-foreground/[0.08] !text-sidebar-accent-foreground",
          }}
        >
          <RadioOutlineIcon size={17} />
          <RailTip>Radios</RailTip>
        </Link>
        <Link
          to="/uploads"
          aria-label="Subidas"
          className="group rail-button outline-none focus-visible:ring-2 focus-visible:ring-headline"
          activeProps={{
            className: "!bg-foreground/[0.08] !text-sidebar-accent-foreground",
          }}
        >
          <UploadOutlineIcon size={17} />
          <RailTip>Subidas</RailTip>
        </Link>
      </div>

      <div className="flex flex-col items-center gap-0.5">
        <Link
          to="/library/liked"
          aria-label={t("nav.liked")}
          className="group relative flex size-8 items-center justify-center overflow-hidden rounded-[7px] bg-[linear-gradient(145deg,#8f83e8,#5b4ea8_58%,#3f3478)] text-white shadow-[0_6px_14px_-8px_rgba(0,0,0,0.8)] outline-none transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-headline"
        >
          <HeartBoldIcon size={14} />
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
                className="group relative -mt-1 block rounded-[4px] ring-2 ring-background transition-transform first:mt-0 hover:z-10 hover:-translate-y-0.5"
              >
                {playlist.coverUrls?.[0] ? (
                  <Cover
                    src={mediaUrl(playlist.coverUrls[0])}
                    alt={playlist.title}
                    className="size-[25px] rounded-[4px]"
                  />
                ) : (
                  <span className="flex size-[25px] items-center justify-center rounded-[4px] bg-sidebar-accent">
                    <PlaylistOutlineIcon size={12} />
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
          activeProps={{ className: "!opacity-100 !bg-sidebar-accent !text-sidebar-accent-foreground" }}
        >
          <CompassOutlineIcon size={16} />
          <RailTip>El archivo</RailTip>
        </Link>
      </div>
    </aside>
  );
}

export function BottomNav({ glass = true }: { glass?: boolean }) {
  const t = useT();
  return (
    <div
      className={cn("relative z-20 shrink-0 md:hidden", glass && "marea-liquid rounded-t-[22px]")}
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 6px)" }}
    >
      <nav
        className="no-scrollbar flex items-stretch gap-0.5 overflow-x-auto px-1.5 pb-1 pt-1.5"
        aria-label={t("nav.main")}
      >
        {NAV.map(({ to, label, Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact }}
            className="group flex min-w-[44px] flex-1 shrink-0 flex-col items-center gap-1 rounded-[9px] px-1 py-1.5 text-[9px] font-medium text-foreground/38 outline-none transition-colors active:scale-[0.97]"
            activeProps={{ className: "!text-headline [&_svg]:text-headline" }}
          >
            <Icon size={20} />
            {t(label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
