import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Heart, Plus } from "lucide-react";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useCreatePlaylist, usePlaylists, useSaved } from "@/lib/liner/queries";
import { mediaUrl } from "@/lib/liner/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/library/")({ head: pageHead("Biblioteca"), component: Library });

type Tab = "playlists" | "albums" | "artists";
const TABS: { id: Tab; label: string }[] = [{ id: "playlists", label: "Listas" }, { id: "albums", label: "Álbumes" }, { id: "artists", label: "Artistas" }];

function Library() {
  const [tab, setTab] = useState<Tab>("playlists");
  const [title, setTitle] = useState("");
  const playlists = usePlaylists();
  const saved = useSaved("playlists");
  const albums = useSaved("albums");
  const artists = useSaved("artists");
  const create = useCreatePlaylist();
  return (
    <div className="pb-6">
      <h1 className="px-5 pt-8 text-[30px] font-bold tracking-tight md:px-8 md:text-[38px]">Biblioteca</h1>
      <div className="flex gap-2 px-5 pt-4 md:px-8">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={tab === t.id}
            className={cn("h-9 rounded-full px-4 text-[14px] font-medium", tab === t.id ? "bg-foreground text-background" : "bg-fill hover:bg-fill-hover")}>{t.label}</button>
        ))}
      </div>
      {tab === "playlists" && (
        <>
          <form className="flex max-w-md gap-2 px-5 pt-5 md:px-8" onSubmit={(e) => { e.preventDefault(); if (title.trim()) create.mutate(title.trim(), { onSuccess: () => setTitle("") }); }}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Nueva lista" className="h-10 min-w-0 flex-1 rounded-[10px] bg-fill px-3 text-[14px] outline-none focus:bg-fill-hover" />
            <button type="submit" disabled={!title.trim() || create.isPending} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-foreground px-3 text-[13px] font-semibold text-background disabled:opacity-40"><Plus className="size-4" /> Crear</button>
          </form>
          <Section title="Tus listas">
            <Shelf>
              <MediaCard link={{ to: "/library/liked" }} title="Me gusta" subtitle="Tus canciones favoritas" cover={undefined} />
              {playlists.data?.map((p) => <MediaCard key={p.id} link={{ to: "/playlist/$id", params: { id: p.id } }} cover={p.coverUrls?.[0] ? mediaUrl(p.coverUrls[0]) : undefined} title={p.title} subtitle={`${p.trackCount ?? 0} canciones`} />)}
            </Shelf>
          </Section>
          {!!saved.data?.length && <Section title="Listas guardadas"><Shelf>{saved.data.map((p) => <MediaCard key={p.id} link={{ to: "/collection/$id", params: { id: p.id } }} cover={p.coverUrl} title={p.title} subtitle={p.subtitle} />)}</Shelf></Section>}
        </>
      )}
      {tab === "albums" && (albums.data?.length ? <Section title="Álbumes guardados"><Shelf>{albums.data.map((a) => <MediaCard key={a.id} link={{ to: "/album/$id", params: { id: a.id } }} cover={a.coverUrl} title={a.title} subtitle={a.subtitle} />)}</Shelf></Section> : <Empty text="Aún no has guardado álbumes. Pulsa el corazón en la página de un álbum." />)}
      {tab === "artists" && (artists.data?.length ? <Section title="Artistas favoritos"><Shelf>{artists.data.map((a) => <MediaCard key={a.id} round link={{ to: "/artist/$id", params: { id: a.id } }} cover={a.coverUrl} title={a.title} subtitle="Artista" />)}</Shelf></Section> : <Empty text="Aún no tienes artistas favoritos. Pulsa el corazón en la página de un artista." />)}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="flex items-center gap-2 px-5 pt-8 text-muted-foreground md:px-8"><Heart className="size-4" /> {text}</p>;
}
