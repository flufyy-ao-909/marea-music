import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { EntityHero } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState, Failed, Loading } from "@/components/app/Status";
import { useLikedTracks } from "@/lib/library/queries";
import { formatTotal, largeCover } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/library/liked")({
  head: pageHead("Me gusta"),
  component: Liked,
});

function Liked() {
  const t = useT();
  const q = useLikedTracks();
  const tracks = q.data ?? [];
  useBackdrop(tracks[0]?.coverUrl ? largeCover(tracks[0].coverUrl) : undefined);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <Failed onRetry={() => void q.refetch()} />;
  return (
    <>
      <EntityHero
        cover={tracks[0]?.coverUrl}
        kicker={t("liked.kicker")}
        title={t("liked.title")}
        meta={formatTotal(tracks)}
        tracks={tracks}
        context="liked"
      />
      <div className="px-3 pb-6 md:px-6">
        {tracks.length ? (
          <TrackList tracks={tracks} context="liked" />
        ) : (
          <EmptyState
            icon={<Heart className="size-5" />}
            title={t("liked.empty")}
            text={t("liked.emptyText")}
          />
        )}
      </div>
    </>
  );
}
