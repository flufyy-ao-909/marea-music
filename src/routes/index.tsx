import { createFileRoute } from "@tanstack/react-router";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { usePopularAlbums, usePopularTracks, useRecentTracks, useSaved } from "@/lib/liner/queries";
import { useMixes } from "@/lib/liner/weekly";
import { player } from "@/lib/player/engine";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({ head: pageHead("Inicio"), component: Home });

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
}

function Home() {
  const { mixes } = useMixes();
  const recent = useRecentTracks();
  const popular = usePopularTracks();
  const albums = usePopularAlbums();
  const artists = useSaved("artists");
  useBackdrop(mixes[0]?.coverUrl);
  return (
    <div className="pb-6">
      <h1 className="px-5 pt-8 text-[30px] font-bold tracking-tight md:px-8 md:text-[38px]">{greeting()}</h1>
      {mixes.length > 0 && (
        <Section title="Hechos para ti">
          <Shelf>
            {mixes.map((m) => (
              <MediaCard key={m.id} size="lg" link={{ to: "/mix/$id", params: { id: m.id } }} cover={m.coverUrl} title={m.title}
                subtitle={m.artists?.join(", ") || m.description || ""} onPlay={() => player().playTracks(m.tracks, 0, `mix:${m.id}`)} />
            ))}
          </Shelf>
        </Section>
      )}
      {!!artists.data?.length && (
        <Section title="Tus artistas favoritos">
          <Shelf>
            {artists.data.map((a) => (
              <MediaCard key={a.id} round link={{ to: "/artist/$id", params: { id: a.id } }} cover={a.coverUrl} title={a.title} subtitle="Artista" />
            ))}
          </Shelf>
        </Section>
      )}
      {recent.tracks.length > 0 && (
        <Section title="Escuchado hace poco">
          <div className="px-3 md:px-6"><TrackList tracks={recent.tracks.slice(0, 8)} context="recent" showAlbum={false} /></div>
        </Section>
      )}
      {!!popular.data?.length && (
        <Section title="Popular esta semana">
          <div className="px-3 md:px-6"><TrackList tracks={popular.data.slice(0, 10)} context="popular" numbered showAlbum={false} /></div>
        </Section>
      )}
      {!!albums.data?.length && (
        <Section title="Álbumes populares">
          <Shelf>
            {albums.data.map((a) => (
              <MediaCard key={a.id} link={{ to: "/album/$id", params: { id: a.id } }} cover={a.coverUrl ?? undefined} title={a.title} subtitle={a.artist} />
            ))}
          </Shelf>
        </Section>
      )}
    </div>
  );
}
