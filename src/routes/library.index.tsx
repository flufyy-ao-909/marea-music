import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Disc3, Heart, Library as LibraryIcon, Loader2, Plus, Users } from "lucide-react";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useBackdrop } from "@/components/app/Backdrop";
import { useCreatePlaylist, usePlaylists, useSaved } from "@/lib/library/queries";
import { useCreateSharedPlaylist, useSharedPlaylists } from "@/lib/social/queries";
import { mediaUrl } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/library/")({
  head: pageHead("Biblioteca"),
  component: Library,
});

type Tab = "playlists" | "shared" | "albums" | "artists";
const TABS: { id: Tab; label: string }[] = [
  { id: "playlists", label: "Listas" },
  { id: "shared", label: "Compartidas" },
  { id: "albums", label: "Álbumes" },
  { id: "artists", label: "Artistas" },
];

function Library() {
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
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          Biblioteca
        </h1>
        <p className="mt-1 text-[13px] text-white/45 md:text-[14px]">
          Lo que guardas, en un solo sitio.
        </p>
      </div>

      <div className="no-scrollbar flex gap-1 overflow-x-auto px-5 pt-5 md:px-8">
        <div className="inline-flex items-center gap-1 rounded-[10px] bg-white/[0.045] p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
              className={cn(
                "h-8 rounded-[9px] px-4 text-[13px] font-semibold transition-colors",
                tab === item.id
                  ? "bg-headline text-[#111308] shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "playlists" && (
        <>
          <form
            className="mx-5 mt-5 flex max-w-xl items-center gap-2 rounded-[10px] bg-white/[0.04] p-1.5 md:mx-8"
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim()) create.mutate(title.trim(), { onSuccess: () => setTitle("") });
            }}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-white/[0.05] text-muted-foreground">
              <Plus className="size-4" />
            </span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              placeholder="Nombre de la nueva lista"
              className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/60"
            />
            <button
              type="submit"
              disabled={!title.trim() || create.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-headline px-4 text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              {create.isPending ? <Loader2 className="size-4 animate-spin" /> : "Crear"}
            </button>
          </form>

          <Section title="Tus listas">
            <Shelf>
              <MediaCard
                link={{ to: "/library/liked" }}
                title="Me gusta"
                subtitle="Tus canciones favoritas"
                cover="/images/liked-cover.svg"
                size="lg"
              />
              {playlists.data?.map((playlist) => (
                <MediaCard
                  key={playlist.id}
                  link={{ to: "/playlist/$id", params: { id: playlist.id } }}
                  cover={playlist.coverUrls?.[0] ? mediaUrl(playlist.coverUrls[0]) : undefined}
                  title={playlist.title}
                  subtitle={`${playlist.trackCount ?? 0} canciones`}
                  size="lg"
                />
              ))}
            </Shelf>
          </Section>
          {!!saved.data?.length && (
            <Section title="Listas guardadas">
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
        <>
          <form
            className="mx-5 mt-5 flex max-w-xl items-center gap-2 rounded-[10px] bg-white/[0.04] p-1.5 md:mx-8"
            onSubmit={(event) => {
              event.preventDefault();
              if (!sharedTitle.trim()) return;
              createShared.mutate(
                { title: sharedTitle.trim() },
                { onSuccess: () => setSharedTitle("") },
              );
            }}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-white/[0.05] text-muted-foreground">
              <Users className="size-4" />
            </span>
            <input
              value={sharedTitle}
              onChange={(event) => setSharedTitle(event.target.value)}
              maxLength={100}
              placeholder="Nombre de la lista compartida"
              className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/60"
            />
            <button
              type="submit"
              disabled={!sharedTitle.trim() || createShared.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-headline px-4 text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              {createShared.isPending ? <Loader2 className="size-4 animate-spin" /> : "Compartir"}
            </button>
          </form>

          {shared.data?.length ? (
            <Section title="Tus listas compartidas">
              <Shelf>
                {shared.data.map((playlist) => (
                  <MediaCard
                    key={playlist.id}
                    link={{ to: "/shared/$id", params: { id: playlist.id } }}
                    cover={playlist.cover_url ?? undefined}
                    title={playlist.title}
                    subtitle={`@${playlist.owner_username} · ${playlist.track_count} canciones · ${playlist.member_count} personas`}
                    size="lg"
                  />
                ))}
              </Shelf>
            </Section>
          ) : (
            <Empty
              icon={<Users className="size-5" />}
              title="Sin listas compartidas"
              text="Crea una arriba o pide a alguien que comparta la suya contigo."
            />
          )}

          <Link
            to="/people"
            className="mx-5 mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline md:mx-8"
          >
            <Users className="size-3.5" /> Ver las personas de Marea
          </Link>
        </>
      )}

      {tab === "albums" &&
        (albums.data?.length ? (
          <Section title="Álbumes guardados">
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
            title="No hay álbumes guardados"
            text="Pulsa el corazón en la página de un álbum para tenerlo aquí."
          />
        ))}

      {tab === "artists" &&
        (artists.data?.length ? (
          <Section title="Artistas favoritos">
            <Shelf>
              {artists.data.map((artist) => (
                <MediaCard
                  key={artist.id}
                  round
                  link={{ to: "/artist/$id", params: { id: artist.id } }}
                  cover={artist.coverUrl}
                  title={artist.title}
                  subtitle="Artista"
                />
              ))}
            </Shelf>
          </Section>
        ) : (
          <Empty
            icon={<Users className="size-5" />}
            title="Aún no sigues a nadie"
            text="Pulsa el corazón en la página de un artista para verlo aquí."
          />
        ))}

      {tab === "playlists" && playlists.isLoading && (
        <p className="mt-6 flex items-center gap-2 px-5 text-[13px] text-muted-foreground md:px-8">
          <LibraryIcon className="size-4 animate-pulse" /> Cargando tus listas…
        </p>
      )}
    </div>
  );
}

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="mx-5 mt-7 flex flex-col items-center rounded-[14px] bg-white/[0.025] px-6 py-10 text-center md:mx-8">
      <span className="flex size-11 items-center justify-center rounded-full bg-fill text-muted-foreground">
        {icon}
      </span>
      <p className="mt-3 text-[15px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">{text}</p>
    </div>
  );
}
