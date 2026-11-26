import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { Failed, Loading } from "@/components/app/Status";
import { useAlbum, useSaved, useToggleSaved } from "@/lib/library/queries";
import { coverOf, formatTotal, largeCover, toClientTrack } from "@/lib/liner/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/album/$id")({ head: pageHead("Álbum"), component: Album });

function Album() {
  const { id } = Route.useParams();
  const q = useAlbum(id);
  const saved = useSaved("albums");
  const toggle = useToggleSaved("albums");
  const a = q.data;
  const cover = a ? largeCover(coverOf(a.cover)) : undefined;
  useBackdrop(cover);
  if (q.isLoading) return <Loading />;
  if (!a) return <Failed onRetry={() => void q.refetch()} />;
  const tracks = a.tracks.map((t) => ({
    ...toClientTrack(t),
    album: { id: a.id, title: a.title },
  }));
  const isSaved = !!saved.data?.some((s) => s.id === a.id);
  return (
    <>
      <EntityHero
        cover={cover}
        kicker="Álbum"
        title={a.title}
        subtitle={a.artists?.map((x) => x.name).join(", ") ?? ""}
        meta={[a.year, formatTotal(tracks)].filter(Boolean).join(" · ")}
        tracks={tracks}
        context={`album:${a.id}`}
        actions={
          <HeroIconButton
            label={isSaved ? "Quitar de la biblioteca" : "Guardar en la biblioteca"}
            active={isSaved}
            onClick={() =>
              toggle.mutate({
                id: a.id,
                saved: isSaved,
                snapshot: {
                  id: a.id,
                  title: a.title,
                  artists: a.artists,
                  year: a.year,
                  cover: a.cover,
                  trackCount: tracks.length,
                },
              })
            }
          >
            <Heart className={cn("size-4", isSaved && "fill-current")} />
          </HeroIconButton>
        }
      />
      <div className="px-3 pb-6 md:px-6">
        <TrackList tracks={tracks} context={`album:${a.id}`} numbered showAlbum={false} />
      </div>
    </>
  );
}
