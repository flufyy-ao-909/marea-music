import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { Failed, Loading } from "@/components/app/Status";
import { useCatalogPlaylist, useSaved, useToggleSaved } from "@/lib/library/queries";
import { coverOf, formatTotal, largeCover, toClientTrack } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/collection/$id")({
  head: pageHead("Lista"),
  component: Collection,
});

function Collection() {
  const { id } = Route.useParams();
  const q = useCatalogPlaylist(id);
  const saved = useSaved("playlists");
  const toggle = useToggleSaved("playlists");
  const p = q.data;
  const cover = p ? largeCover(coverOf(p.cover)) : undefined;
  useBackdrop(cover);
  if (q.isLoading) return <Loading />;
  if (!p) return <Failed onRetry={() => void q.refetch()} />;
  const tracks = p.tracks.map(toClientTrack);
  const isSaved = !!saved.data?.some((s) => s.id === p.id);
  return (
    <>
      <EntityHero
        cover={cover}
        kicker="Lista"
        title={p.title}
        subtitle={p.author ?? ""}
        meta={formatTotal(tracks)}
        tracks={tracks}
        context={`collection:${p.id}`}
        actions={
          <HeroIconButton
            label={isSaved ? "Quitar de la biblioteca" : "Guardar en la biblioteca"}
            active={isSaved}
            onClick={() =>
              toggle.mutate({
                id: p.id,
                saved: isSaved,
                snapshot: {
                  id: p.id,
                  title: p.title,
                  author: p.author,
                  cover: p.cover,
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
        <TrackList tracks={tracks} context={`collection:${p.id}`} numbered />
      </div>
    </>
  );
}
