import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { TrackList } from "@/components/app/TrackList";
import { Loading } from "@/components/app/Status";
import { useSearch } from "@/lib/liner/queries";
import { coverOf, toClientTrack } from "@/lib/liner/model";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/search")({ head: pageHead("Buscar"), component: Search });

function Search() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const res = useSearch(debounced);
  const items = res.data?.items ?? [];
  const tracks = items.flatMap((i) => (i.type === "track" ? [toClientTrack(i)] : []));
  const artists = items.flatMap((i) => (i.type === "artist" ? [i] : []));
  const albums = items.flatMap((i) => (i.type === "album" ? [i] : []));
  const lists = items.flatMap((i) => (i.type === "playlist" ? [i] : []));
  return (
    <div className="pb-6">
      <div className="px-5 pt-8 md:px-8">
        <h1 className="text-[30px] font-bold tracking-tight md:text-[38px]">Buscar</h1>
        <label className="mt-4 flex h-12 max-w-xl items-center gap-3 rounded-[14px] bg-fill px-4">
          <SearchIcon className="size-5 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Canciones, artistas, álbumes o listas" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </label>
      </div>
      {debounced && res.isLoading && <Loading />}
      {debounced && res.isError && <p className="px-5 pt-6 text-muted-foreground md:px-8">No se pudo buscar. Inténtalo de nuevo.</p>}
      {debounced && !res.isLoading && !res.isError && !items.length && <p className="px-5 pt-6 text-muted-foreground md:px-8">Sin resultados para “{debounced}”.</p>}
      {tracks.length > 0 && <Section title="Canciones"><div className="px-3 md:px-6"><TrackList tracks={tracks.slice(0, 10)} context={`search:${debounced}`} /></div></Section>}
      {artists.length > 0 && <Section title="Artistas"><Shelf>{artists.map((a) => <MediaCard key={a.id} round link={{ to: "/artist/$id", params: { id: a.id } }} cover={coverOf(a.cover)} title={a.name} subtitle="Artista" />)}</Shelf></Section>}
      {albums.length > 0 && <Section title="Álbumes"><Shelf>{albums.map((a) => <MediaCard key={a.id} link={{ to: "/album/$id", params: { id: a.id } }} cover={coverOf(a.cover)} title={a.title} subtitle={a.artists?.map((x) => x.name).join(", ") ?? ""} />)}</Shelf></Section>}
      {lists.length > 0 && <Section title="Listas"><Shelf>{lists.map((p) => <MediaCard key={p.id} link={{ to: "/collection/$id", params: { id: p.id } }} cover={coverOf(p.cover)} title={p.title} subtitle={p.author ?? "Lista"} />)}</Shelf></Section>}
    </div>
  );
}
