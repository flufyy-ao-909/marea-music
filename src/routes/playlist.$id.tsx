import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ListMusic, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState, Failed, Loading } from "@/components/app/Status";
import { qk, usePlaylist, useRemoveFromPlaylist } from "@/lib/liner/queries";
import { liner } from "@/lib/liner/endpoints";
import { formatTotal, largeCover, mediaUrl } from "@/lib/liner/model";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/playlist/$id")({ head: pageHead("Lista"), component: Playlist });

function Playlist() {
  const { id } = Route.useParams();
  const q = usePlaylist(id);
  const remove = useRemoveFromPlaylist(id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const cover = q.data ? (q.data.playlist.coverUrls?.[0] ? mediaUrl(q.data.playlist.coverUrls[0]) : q.data.tracks[0]?.coverUrl) : undefined;
  useBackdrop(cover ? largeCover(cover) : undefined);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Failed onRetry={() => void q.refetch()} />;
  const { playlist, tracks } = q.data;
  const del = async () => {
    if (!window.confirm(`¿Eliminar la lista “${playlist.title}”?`)) return;
    try {
      await liner.deletePlaylist(id);
      await qc.invalidateQueries({ queryKey: qk.playlists });
      void navigate({ to: "/library" });
    } catch {
      toast.error("No se pudo eliminar la lista.");
    }
  };
  return (
    <>
      <EntityHero cover={cover} kicker="Lista" title={playlist.title} {...(playlist.description ? { subtitle: playlist.description } : {})} meta={formatTotal(tracks)} tracks={tracks} context={`playlist:${id}`}
        actions={<HeroIconButton label="Eliminar lista" onClick={() => void del()}><Trash2 className="size-4" /></HeroIconButton>} />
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
            title="Esta lista está vacía"
            text="Añade canciones desde el menú ⋯ de cualquier canción."
          />
        )}
      </div>
    </>
  );
}
