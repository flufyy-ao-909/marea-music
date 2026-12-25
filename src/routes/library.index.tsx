import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  Disc3,
  Heart,
  Library as LibraryIcon,
  Loader2,
  Plus,
  Radio as RadioIcon,
  Upload,
  Users,
} from "lucide-react";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useBackdrop } from "@/components/app/Backdrop";
import { useCreatePlaylist, usePlaylists, useSaved } from "@/lib/library/queries";
import { useCreateSharedPlaylist, useSharedPlaylists } from "@/lib/social/queries";
import { mediaUrl } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";
import { useT, type MessageKey } from "@/lib/i18n";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/library/")({
  head: pageHead("Biblioteca"),
  component: Library,
});

type Tab = "playlists" | "shared" | "albums" | "artists";
const TABS: { id: Tab; label: MessageKey }[] = [
  { id: "playlists", label: "library.playlists" },
  { id: "shared", label: "library.shared" },
  { id: "albums", label: "library.albums" },
  { id: "artists", label: "library.artists" },
];

function Library() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("playlists");
  const [title, setTitle] = useState("");
  const playlists = usePlaylists();
  const saved = useSaved("playlists");
  const albums = useSaved("albums");
  const artists = useSaved("artists");
  const create = useCreatePlaylist();
  const [sharedTitle, setSharedTitle] = useState("");
  const shared = useSharedPlaylists();
  const createShared = useCreateSharedPlaylist();
  const firstCover = playlists.data?.[0]?.coverUrls?.[0];
  useBackdrop(firstCover ? mediaUrl(firstCover) : "/images/liked-cover.svg");

  return (
    <div className="pb-6">
      <div className="px-5 pt-5 md:px-7 md:pt-6">
        <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] md:text-[30px]">
          {t("library.title")}
        </h1>
        <p className="mt-0.5 text-[12px] text-foreground/42">{t("library.subtitle")}</p>
      </div>

      <div className="no-scrollbar flex gap-1 overflow-x-auto px-5 pt-4 md:px-7">
        <div className="inline-flex items-center gap-1 rounded-[8px] bg-foreground/[0.03] p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
              className={cn(
                "h-7 rounded-[6px] px-3 text-[12px] font-medium transition-colors",
                tab === item.id
                  ? "bg-foreground/[0.09] text-foreground ring-1 ring-inset ring-foreground/10"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-5 pt-3 md:px-7">
        <Link
          to="/radio"
          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-foreground/[0.045] px-3 text-[11.5px] font-medium text-foreground/65 transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
        >
          <RadioIcon className="size-3.5" /> Radios
        </Link>
        <Link
          to="/uploads"
          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-foreground/[0.045] px-3 text-[11.5px] font-medium text-foreground/65 transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
        >
          <Upload className="size-3.5" /> Subidas de la comunidad
        </Link>
      </div>

      {tab === "playlists" && (
        <>
          <form
            className="mx-5 mt-4 flex max-w-xl items-center gap-2 rounded-[8px] bg-foreground/[0.035] p-1 md:mx-7"
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim()) create.mutate(title.trim(), { onSuccess: () => setTitle("") });
            }}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-foreground/[0.05] text-muted-foreground">
              <Plus className="size-3.5" />
            </span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              placeholder={t("library.newPlaylist")}
              className="h-9 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/60 md:text-[13px]"
            />
            <button
              type="submit"
              disabled={!title.trim() || create.isPending}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-headline px-3.5 text-[12px] font-semibold text-background transition duration-200 active:scale-[0.97] disabled:opacity-40"
            >
              {create.isPending ? <Loader2 className="size-4 animate-spin" /> : t("library.create")}
            </button>
          </form>

          <Section title={t("library.yours")}>
            <Shelf>
              <MediaCard
                link={{ to: "/library/liked" }}
                title={t("library.liked")}
                subtitle={t("library.likedSubtitle")}
                cover="/images/liked-cover.svg"
                size="lg"
              />
              {playlists.data?.map((playlist) => (
                <MediaCard
                  key={playlist.id}
                  link={{ to: "/playlist/$id", params: { id: playlist.id } }}
                  cover={playlist.coverUrls?.[0] ? mediaUrl(playlist.coverUrls[0]) : undefined}
                  title={playlist.title}
                  subtitle={t("common.songs", { count: playlist.trackCount ?? 0 })}
                  size="lg"
                />
              ))}
            </Shelf>
          </Section>
          {!!saved.data?.length && (
            <Section title={t("library.savedLists")}>
              <Shelf>
                {saved.data.map((playlist) => (
                  <MediaCard
                    key={playlist.id}
                    link={{ to: "/collection/$id", params: { id: playlist.id } }}
                    cover={playlist.coverUrl}
                    title={playlist.title}
                    subtitle={playlist.subtitle}
                  />
                ))}
              </Shelf>
            </Section>
          )}
        </>
      )}

      {tab === "shared" && (
        <SocialAgeGate>
          <form
            className="mx-5 mt-4 flex max-w-xl items-center gap-2 rounded-[8px] bg-foreground/[0.035] p-1 md:mx-7"
            onSubmit={(event) => {
              event.preventDefault();
              if (!sharedTitle.trim()) return;
              createShared.mutate(
                { title: sharedTitle.trim() },
                { onSuccess: () => setSharedTitle("") },
              );
            }}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-foreground/[0.05] text-muted-foreground">
              <Users className="size-3.5" />
            </span>
            <input
              value={sharedTitle}
              onChange={(event) => setSharedTitle(event.target.value)}
              maxLength={100}
              placeholder={t("library.newShared")}
              className="h-9 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/60 md:text-[13px]"
            />
            <button
              type="submit"
              disabled={!sharedTitle.trim() || createShared.isPending}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-headline px-3.5 text-[12px] font-semibold text-background transition duration-200 active:scale-[0.97] disabled:opacity-40"
            >
              {createShared.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                t("library.share")
              )}
            </button>
          </form>

          {shared.data?.length ? (
            <Section title={t("library.sharedLists")}>
              <Shelf>
                {shared.data.map((playlist) => (
                  <MediaCard
                    key={playlist.id}
                    link={{ to: "/shared/$id", params: { id: playlist.id } }}
                    cover={playlist.cover_url ?? undefined}
                    title={playlist.title}
                    subtitle={`@${playlist.owner_username} · ${t("common.songs", { count: playlist.track_count })} · ${playlist.member_count}`}
                    size="lg"
                  />
                ))}
              </Shelf>
            </Section>
          ) : (
            <Empty
              icon={<Users className="size-5" />}
              title={t("library.noShared")}
              text={t("library.noSharedText")}
            />
          )}

          <Link
            to="/people"
            className="mx-5 mt-4 inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline md:mx-7"
          >
            <Users className="size-3.5" /> {t("library.seePeople")}
          </Link>
        </SocialAgeGate>
      )}

      {tab === "albums" &&
        (albums.data?.length ? (
          <Section title={t("library.savedAlbums")}>
            <Shelf>
              {albums.data.map((album) => (
                <MediaCard
                  key={album.id}
                  link={{ to: "/album/$id", params: { id: album.id } }}
                  cover={album.coverUrl}
                  title={album.title}
                  subtitle={album.subtitle}
                />
              ))}
            </Shelf>
          </Section>
        ) : (
          <Empty
            icon={<Disc3 className="size-5" />}
            title={t("library.noAlbums")}
            text={t("library.noAlbumsText")}
          />
        ))}

      {tab === "artists" &&
        (artists.data?.length ? (
          <Section title={t("library.favoriteArtists")}>
            <Shelf>
              {artists.data.map((artist) => (
                <MediaCard
                  key={artist.id}
                  round
                  link={{ to: "/artist/$id", params: { id: artist.id } }}
                  cover={artist.coverUrl}
                  title={artist.title}
                  subtitle={t("common.artist")}
                />
              ))}
            </Shelf>
          </Section>
        ) : (
          <Empty
            icon={<Users className="size-5" />}
            title={t("library.noArtists")}
            text={t("library.noArtistsText")}
          />
        ))}

      {tab === "playlists" && playlists.isLoading && (
        <p className="mt-6 flex items-center gap-2 px-5 text-[13px] text-muted-foreground md:px-8">
          <LibraryIcon className="size-4 animate-pulse" /> {t("library.loading")}
        </p>
      )}
    </div>
  );
}

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="mx-5 mt-6 flex flex-col items-center rounded-[8px] bg-foreground/[0.025] px-6 py-9 text-center md:mx-7">
      <span className="flex size-10 items-center justify-center rounded-full bg-fill text-muted-foreground">
        {icon}
      </span>
      <p className="mt-3 text-[13.5px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-muted-foreground">{text}</p>
    </div>
  );
}
