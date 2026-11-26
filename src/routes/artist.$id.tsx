import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { Failed, Loading } from "@/components/app/Status";
import { useArtist, useSaved, useToggleSaved } from "@/lib/library/queries";
import { coverOf, largeCover, toClientTrack } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/artist/$id")({
  head: pageHead("Artista"),
  component: Artist,
});

function Artist() {
  const { id } = Route.useParams();
  const q = useArtist(id);
  const saved = useSaved("artists");
  const toggle = useToggleSaved("artists");
  const a = q.data;
  const cover = a ? largeCover(coverOf(a.cover) || a.geniusImageUrl || "") : undefined;
  useBackdrop(cover);
  if (q.isLoading) return <Loading />;
  if (!a) return <Failed onRetry={() => void q.refetch()} />;
  const tracks = a.tracks.map(toClientTrack);
  const isSaved = !!saved.data?.some((s) => s.id === a.id);
  return (
    <>
      <EntityHero
        round
        cover={cover}
        kicker={a.verified ? "Artista verificado" : "Artista"}
        title={a.name}
        meta={
          a.monthlyListeners
            ? `${a.monthlyListeners} oyentes mensuales`
            : `${tracks.length} canciones`
        }
        tracks={tracks}
        context={`artist:${a.id}`}
        actions={
          <HeroIconButton
            label={isSaved ? "Quitar de favoritos" : "Añadir a favoritos"}
            active={isSaved}
            onClick={() =>
              toggle.mutate({
                id: a.id,
                saved: isSaved,
                snapshot: { id: a.id, name: a.name, cover: a.cover },
              })
            }
          >
            <Heart className={cn("size-4", isSaved && "fill-current")} />
          </HeroIconButton>
        }
      />
      {tracks.length > 0 && (
        <Section title="Populares">
          <div className="px-3 md:px-6">
            <TrackList tracks={tracks.slice(0, 10)} context={`artist:${a.id}`} numbered />
          </div>
        </Section>
      )}
      {a.albums.length > 0 && (
        <Section title="Álbumes">
          <Shelf>
            {a.albums.map((x) => (
              <MediaCard
                key={x.id}
                link={{ to: "/album/$id", params: { id: x.id } }}
                cover={coverOf(x.cover)}
                title={x.title}
                subtitle={x.year ? String(x.year) : "Álbum"}
              />
            ))}
          </Shelf>
        </Section>
      )}
      {a.singles.length > 0 && (
        <Section title="Sencillos y EP">
          <Shelf>
            {a.singles.map((x) => (
              <MediaCard
                key={x.id}
                link={{ to: "/album/$id", params: { id: x.id } }}
                cover={coverOf(x.cover)}
                title={x.title}
                subtitle={x.releaseType === "ep" ? "EP" : "Sencillo"}
              />
            ))}
          </Shelf>
        </Section>
      )}
      {a.bio && (
        <Section title="Acerca de">
          <p className="max-w-2xl px-5 text-[14px] leading-relaxed text-muted-foreground md:px-8">
            {a.bio}
          </p>
        </Section>
      )}
      <div className="h-6" />
    </>
  );
}
