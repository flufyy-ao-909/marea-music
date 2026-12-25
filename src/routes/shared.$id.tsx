import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Crown,
  Globe,
  Loader2,
  Lock,
  Plus,
  Share2,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { EntityHero, HeroIconButton } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { Cover } from "@/components/app/Cover";
import { UserAvatar } from "@/components/app/UserAvatar";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState, Loading } from "@/components/app/Status";
import { catalog } from "@/lib/catalog/catalog";
import { formatTotal, mediaUrl, toClientTrack, type Track } from "@/lib/music/model";
import { pageHead } from "@/lib/head";
import { usePublishPost } from "@/lib/social/feed-queries";
import { cn } from "@/lib/utils";
import type { MemberRole } from "@/lib/social/api";
import {
  useAddSharedTrack,
  useDeleteSharedPlaylist,
  useRemoveMember,
  useRemoveSharedTrack,
  useSharePlaylist,
  useSharedPlaylist,
  useUpdateSharedPlaylist,
} from "@/lib/social/queries";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/shared/$id")({
  head: pageHead("Lista compartida"),
  component: SharedPlaylistPageGated,
});

function SharedPlaylistPageGated() {
  return (
    <SocialAgeGate>
      <SharedPlaylistPage />
    </SocialAgeGate>
  );
}

const field =
  "h-10 w-full rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground/25";

function SharedPlaylistPage() {
  const { id } = Route.useParams();
  const q = useSharedPlaylist(id);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [role, setRole] = useState<MemberRole>("viewer");
  const addTrack = useAddSharedTrack(id);
  const removeTrack = useRemoveSharedTrack(id);
  const share = useSharePlaylist(id);
  const removeMember = useRemoveMember(id);
  const update = useUpdateSharedPlaylist(id);
  const remove = useDeleteSharedPlaylist();
  const publish = usePublishPost();

  const search = useQuery({
    queryKey: ["catalog", "search", query.trim()],
    enabled: query.trim().length > 1,
    staleTime: 60_000,
    queryFn: () => catalog.search(query.trim(), "track"),
  });

  const playlist = q.data?.playlist;
  const cover = playlist?.cover_url ? mediaUrl(playlist.cover_url) : undefined;
  useBackdrop(cover);

  if (q.isLoading) return <Loading />;
  if (!q.data || !playlist) {
    return (
      <div className="px-5 py-10 md:px-8">
        <EmptyState
          icon={<Users className="size-5" />}
          title="No tienes acceso a esta lista"
          text="Pide al propietario que vuelva a compartirla contigo."
        />
      </div>
    );
  }

  const canManage = playlist.is_owner || playlist.viewer_is_admin;
  const canEdit = canManage || playlist.my_role === "editor";
  const tracks = q.data.tracks;
  const listTracks: Track[] = tracks.map((row) => ({ ...row.track, playlistItemId: row.id }));
  const results = (search.data?.items ?? [])
    .filter((item) => item.type === "track")
    .map((item) => toClientTrack(item))
    .filter((track) => track.id)
    .slice(0, 8);

  const confirmDelete = () => {
    if (!window.confirm(`¿Eliminar la lista “${playlist.title}” para todos?`)) return;
    remove.mutate(id, { onSuccess: () => void navigate({ to: "/library" }) });
  };

  return (
    <>
      <EntityHero
        cover={cover}
        kicker={playlist.is_public ? "Lista pública" : "Lista compartida"}
        title={playlist.title}
        subtitle={`De @${playlist.owner_username}`}
        meta={formatTotal(listTracks)}
        tracks={listTracks}
        context={`shared:${id}`}
        actions={
          <>
            <HeroIconButton
              label="Compartir en el feed"
              onClick={() => publish.mutate({ body: "", playlistId: id })}
            >
              <Share2 className="size-4" />
            </HeroIconButton>
            {canManage && (
              <HeroIconButton label="Eliminar lista" onClick={confirmDelete}>
                <Trash2 className="size-4" />
              </HeroIconButton>
            )}
          </>
        }
      />

      <div className="px-3 md:px-6">
        {listTracks.length ? (
          <TrackList
            tracks={listTracks}
            context={`shared:${id}`}
            {...(canEdit
              ? {
                  onRemove: (track: Track) => {
                    const row = tracks.find((item) => item.id === track.playlistItemId);
                    if (row) removeTrack.mutate(row);
                  },
                }
              : {})}
          />
        ) : (
          <EmptyState
            icon={<Users className="size-5" />}
            title="Todavía no hay canciones"
            text="Busca abajo y añade la primera canción a esta lista compartida."
          />
        )}
      </div>

      {canEdit && (
        <section className="mx-3 mt-6 rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02] p-4 md:mx-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
            Añadir canciones
          </p>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Busca una canción…"
            className={cn(field, "mt-2")}
          />
          {search.isFetching && (
            <p className="mt-2 flex items-center gap-2 text-[12px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Buscando…
            </p>
          )}
          <ul className="mt-2 divide-y divide-white/[0.05]">
            {results.map((track) => (
              <li key={track.id} className="flex items-center gap-3 py-2">
                {track.coverUrl ? (
                  <Cover src={track.coverUrl} alt="" className="size-9 rounded-[6px]" />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{track.title}</span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">
                    {track.artists}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => addTrack.mutate({ track })}
                  disabled={addTrack.isPending}
                  aria-label={`Añadir ${track.title}`}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-foreground/[0.07] transition-colors hover:bg-foreground/[0.12] disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-3 mt-6 mb-8 rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02] p-4 md:mx-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
            Personas con acceso
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => update.mutate({ is_public: !playlist.is_public })}
              className="inline-flex items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/[0.04] px-3 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {playlist.is_public ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
              {playlist.is_public ? "Pública" : "Privada"}
            </button>
          )}
        </div>

        <ul className="mt-3 space-y-2">
          <li className="flex items-center gap-3">
            <UserAvatar
              src={playlist.owner_avatar}
              name={playlist.owner_name || playlist.owner_username}
              className="size-8 text-[11px]"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {playlist.owner_name || playlist.owner_username}
              </span>
              <span className="block truncate text-[11.5px] text-muted-foreground">
                @{playlist.owner_username}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <Crown className="size-3.5" /> Propietario
            </span>
          </li>
          {q.data.members.map((member) => (
            <li key={member.user_id} className="flex items-center gap-3">
              <UserAvatar
                src={member.avatar_url}
                name={member.display_name || member.username}
                className="size-8 text-[11px]"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {member.display_name || member.username}
                </span>
                <span className="block truncate text-[11.5px] text-muted-foreground">
                  @{member.username} · {member.role === "editor" ? "puede editar" : "solo escucha"}
                </span>
              </span>
              {canManage && (
                <button
                  type="button"
                  onClick={() => removeMember.mutate(member.user_id)}
                  aria-label={`Quitar a ${member.username}`}
                  className="inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
                >
                  <UserMinus className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>

        {canManage && (
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (!identifier.trim()) return;
              share.mutate({ identifier, role }, { onSuccess: () => setIdentifier("") });
            }}
          >
            <input
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="@usuario o correo"
              className={cn(field, "flex-1")}
            />
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as MemberRole)}
              className="h-10 rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-2 text-[13px] outline-none"
            >
              <option value="viewer">Solo escuchar</option>
              <option value="editor">Puede editar</option>
            </select>
            <button
              type="submit"
              disabled={!identifier.trim() || share.isPending}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              {share.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              Compartir
            </button>
          </form>
        )}
      </section>
    </>
  );
}
