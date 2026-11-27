import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ListMusic, Trash2 } from "lucide-react";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { BanListButton } from "@/components/app/BanListButton";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState, Failed, Loading } from "@/components/app/Status";
import { useDeletePlaylist, usePlaylist, useRemoveFromPlaylist } from "@/lib/library/queries";
import { formatTotal, largeCover, mediaUrl } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/playlist/$id")({
  head: pageHead("Lista"),
  component: Playlist,
});

function Playlist() {
  const { id } = Route.useParams();
  const t = useT();
  const q = usePlaylist(id);
  const remove = useRemoveFromPlaylist(id);
  const deleteList = useDeletePlaylist();
  const navigate = useNavigate();
  const cover = q.data
    ? q.data.playlist.coverUrls?.[0]
      ? mediaUrl(q.data.playlist.coverUrls[0])
      : q.data.tracks[0]?.coverUrl
    : undefined;
  useBackdrop(cover ? largeCover(cover) : undefined);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Failed onRetry={() => void q.refetch()} />;
  const { playlist, tracks } = q.data;
  const del = () => {
    if (!window.confirm(t("playlist.confirmDelete", { title: playlist.title }))) return;
    deleteList.mutate(id, {
      onSuccess: () => {
        void navigate({ to: "/library" });
      },
    });
  };
  return (
    <>
      <EntityHero
        cover={cover}
        kicker={t("playlist.kicker")}
        title={playlist.title}
        {...(playlist.description ? { subtitle: playlist.description } : {})}
        meta={formatTotal(tracks)}
        tracks={tracks}
        context={`playlist:${id}`}
        actions={
          <>
            <BanListButton tracks={tracks} />
            <HeroIconButton label={t("common.delete")} onClick={del}>
              <Trash2 className="size-4" />
            </HeroIconButton>
          </>
        }
      />
      <div className="px-3 pb-6 md:px-6">
        {tracks.length ? (
          <TrackList
            tracks={tracks}
            context={`playlist:${id}`}
            onRemove={(track) => {
              if (track.playlistItemId) remove.mutate(track.playlistItemId);
            }}
          />
        ) : (
          <EmptyState
            icon={<ListMusic className="size-5" />}
            title={t("playlist.empty")}
            text={t("playlist.emptyText")}
          />
        )}
      </div>
    </>
  );
}
