import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Heart,
  ListMusic,
  Loader2,
  Music4,
  Play,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { UserAvatar } from "@/components/app/UserAvatar";
import { EmptyState, Loading } from "@/components/app/Status";
import { useAuth } from "@/lib/auth/use-auth";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";
import { useSharedPlaylists } from "@/lib/social/queries";
import { StoriesBar } from "@/components/feed/StoriesBar";
import { MissionsStrip } from "@/components/social/MissionsStrip";
import { UserBadges, VerifiedMark } from "@/components/social/UserBadges";
import { player } from "@/lib/player/engine";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { AvatarFrame } from "@/components/social/AvatarFrame";
import type { Track } from "@/lib/music/model";
import {
  useDeletePost,
  useFeed,
  useMyProfile,
  usePublishPost,
  useSimilarTracks,
  useTogglePostLike,
  useTrendingTracks,
} from "@/lib/social/feed-queries";
import type { FeedFilter } from "@/lib/social/feed";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/feed")({
  head: pageHead("Feed"),
  component: FeedGated,
});

function FeedGated() {
  return (
    <SocialAgeGate>
      <Feed />
    </SocialAgeGate>
  );
}

const TABS: { id: FeedFilter; label: string }[] = [
  { id: "all", label: "Todo" },
  { id: "following", label: "Siguiendo" },
  { id: "mine", label: "Tuyo" },
];

function timeAgo(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "ayer" : `hace ${days} días`;
}

function Avatar({
  avatarUrl,
  frame,
  name,
  size = "md",
}: {
  avatarUrl: string | null;
  frame?: string | null;
  name: string;
  size?: "md" | "lg";
}) {
  const avatarSize = size === "md" ? "size-9" : "size-10";
  return (
    <AvatarFrame frameId={frame} pad={size === "md" ? 3 : 4} className="shrink-0">
      <UserAvatar src={avatarUrl} name={name} className={cn(avatarSize, "text-[12px]")} />
    </AvatarFrame>
  );
}

function Feed() {
  const { user } = useAuth();
  const me = useMyProfile();
  const [filter, setFilter] = useState<FeedFilter>("all");
  const feed = useFeed(filter);
  const playlists = useSharedPlaylists();
  const publish = usePublishPost();
  const remove = useDeletePost();
  const like = useTogglePostLike();
  const playing = usePlayer((state) => currentTrack(state));
  const [body, setBody] = useState("");
  const [playlistId, setPlaylistId] = useState("");
  const [track, setTrack] = useState<Track | null>(null);

  const isAdmin = me.data?.role === "admin";
  const posts = feed.data?.pages.flat() ?? [];
  const canPublish = Boolean(body.trim() || playlistId || track);

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          Feed
        </h1>
        <p className="mt-1 text-[13px] text-foreground/45 md:text-[14px]">
          Lo que comparte la gente de Marea.
        </p>
        <Link
          to="/people"
          className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <Users className="size-3.5" /> Ver personas
        </Link>
      </div>

      <MissionsStrip />

      <StoriesBar />

      <form
        className="mx-5 mt-5 rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02] p-4 md:mx-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canPublish) return;
          publish.mutate(
            { body, playlistId: playlistId || null, track },
            {
              onSuccess: () => {
                setBody("");
                setPlaylistId("");
                setTrack(null);
              },
            },
          );
        }}
      >
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Comparte una canción, una lista o lo que estés escuchando…"
          className="w-full resize-none bg-transparent text-[14px] leading-relaxed outline-none placeholder:text-muted-foreground/60"
        />

        {track && (
          <div className="mb-2 flex items-center gap-2.5 rounded-[10px] border border-foreground/[0.08] bg-foreground/[0.04] p-2">
            <Cover src={track.coverUrl} alt="" className="size-9 rounded-[6px]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-medium">{track.title}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {track.artists}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setTrack(null)}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
              aria-label="Quitar canción"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={playlistId}
            onChange={(event) => setPlaylistId(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-2 text-[13px] outline-none"
          >
            <option value="">Sin lista adjunta</option>
            {playlists.data?.map((playlist) => (
              <option key={playlist.id} value={playlist.id}>
                {playlist.title}
              </option>
            ))}
          </select>

          {playing && track?.id !== playing.id && (
            <button
              type="button"
              onClick={() => setTrack(playing)}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-foreground/10 px-3 text-[12.5px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <Music4 className="size-3.5" /> Añadir lo que suena
            </button>
          )}

          <button
            type="submit"
            disabled={publish.isPending || !canPublish}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background transition-transform active:scale-[0.97] disabled:opacity-40"
          >
            {publish.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            Publicar
          </button>
        </div>
        {body.length > 400 && (
          <p className="mt-1.5 text-right text-[11px] tabular-nums text-muted-foreground/60">
            {body.length}/500
          </p>
        )}
      </form>

      <div className="mx-5 mt-4 flex items-center gap-1 md:mx-8">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            aria-pressed={filter === tab.id}
            className={cn(
              "h-9 rounded-[9px] px-3.5 text-[12.5px] font-semibold transition-colors sm:h-8",
              filter === tab.id
                ? "bg-foreground/[0.1] text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feed.isLoading ? (
        <Loading />
      ) : posts.length ? (
        <>
          <ul className="mx-5 mt-4 space-y-3 md:mx-8">
            {posts.map((post) => {
              const mine = post.user_id === user?.id;
              const canDelete = mine || isAdmin;
              return (
                <li
                  key={post.id}
                  className="rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02] p-4"
                >
                  <div className="flex items-center gap-3">
                    <Link
                      to="/u/$username"
                      params={{ username: post.username }}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <Avatar
                        avatarUrl={post.avatar_url}
                        frame={post.avatar_frame}
                        name={post.display_name || post.username}
                      />
                      <span className="min-w-0">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-semibold">
                            {post.display_name || post.username}
                          </span>
                          <VerifiedMark profile={post} className="[&_svg]:size-3.5" />
                          <UserBadges profile={post} limit={2} />
                        </span>
                        <span className="block truncate text-[11.5px] text-muted-foreground">
                          @{post.username} · {timeAgo(post.created_at)}
                        </span>
                      </span>
                    </Link>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => remove.mutate(post.id)}
                        aria-label="Eliminar publicación"
                        className="ml-auto inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>

                  {post.body && (
                    <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed">
                      {post.body}
                    </p>
                  )}

                  {post.track && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!post.track) return;
                        player().playTracks([post.track], 0, "feed:post");
                      }}
                      className="mt-3 flex w-full items-center gap-3 rounded-[12px] border border-foreground/[0.08] bg-foreground/[0.03] p-2.5 text-left transition-colors hover:bg-foreground/[0.06]"
                    >
                      <Cover src={post.track.coverUrl} alt="" className="size-11 rounded-[7px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">
                          {post.track.title}
                        </span>
                        <span className="block truncate text-[11.5px] text-muted-foreground">
                          {post.track.artists}
                        </span>
                      </span>
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-headline text-background">
                        <Play className="size-3.5 fill-current" />
                      </span>
                    </button>
                  )}

                  {post.playlist_id && (
                    <Link
                      to="/shared/$id"
                      params={{ id: post.playlist_id }}
                      className="mt-3 inline-flex items-center gap-2 rounded-[10px] border border-foreground/[0.08] bg-foreground/[0.04] px-3 py-2 text-[12.5px] font-medium transition-colors hover:bg-foreground/[0.07]"
                    >
                      <ListMusic className="size-4 text-accent" />
                      {post.playlist_title ?? "Lista compartida"}
                    </Link>
                  )}

                  <div className="mt-3 flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => like.mutate({ postId: post.id, liked: !post.liked_by_me })}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[12.5px] transition-colors",
                        post.liked_by_me
                          ? "text-accent"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      aria-pressed={post.liked_by_me}
                    >
                      <Heart className={cn("size-4", post.liked_by_me && "fill-current")} />
                      {post.like_count}
                    </button>
                    {!mine && (
                      <Link
                        to="/u/$username"
                        params={{ username: post.username }}
                        className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <UserPlus className="size-3.5" /> Ver perfil
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {feed.hasNextPage && (
            <div className="mx-5 mt-4 flex justify-center md:mx-8">
              <button
                type="button"
                onClick={() => void feed.fetchNextPage()}
                disabled={feed.isFetchingNextPage}
                className="inline-flex h-9 items-center gap-2 rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-4 text-[12.5px] font-semibold text-foreground/75 transition-colors hover:bg-foreground/[0.08] hover:text-foreground disabled:opacity-50"
              >
                {feed.isFetchingNextPage && <Loader2 className="size-3.5 animate-spin" />}
                Cargar más
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="mx-5 md:mx-8">
          <EmptyState
            icon={<Users className="size-5" />}
            title={
              filter === "following"
                ? "Aún no sigues a nadie"
                : filter === "mine"
                  ? "No has publicado nada"
                  : "El feed está vacío"
            }
            text={
              filter === "following"
                ? "Abre un perfil y pulsa Seguir para ver sus novedades aquí."
                : filter === "mine"
                  ? "Comparte una canción o una lista para empezar."
                  : "Publica algo o comparte una lista para empezar."
            }
          />
        </div>
      )}

      <Suggestions />
    </div>
  );
}

function Suggestions() {
  const trending = useTrendingTracks();
  const similar = useSimilarTracks();
  return (
    <>
      <SuggestRow
        title="Pegando ahora"
        subtitle="Lo que más está sonando esta semana"
        tracks={trending.data ?? []}
        loading={trending.isLoading}
      />
      <SuggestRow
        title="Parecido a lo que escuchas"
        subtitle="Sacado de tus me gusta"
        tracks={similar.data ?? []}
        loading={similar.isLoading}
      />
    </>
  );
}

function SuggestRow({
  title,
  subtitle,
  tracks,
  loading,
}: {
  title: string;
  subtitle: string;
  tracks: Track[];
  loading?: boolean;
}) {
  if (!tracks.length) {
    if (!loading) return null;
    return (
      <p className="px-5 pt-5 text-[12.5px] text-muted-foreground md:px-8">
        Cargando {title.toLowerCase()}…
      </p>
    );
  }
  return (
    <section className="mt-6">
      <div className="flex items-end justify-between gap-3 px-5 md:px-8">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
          <p className="text-[12px] text-muted-foreground">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => player().playTracks(tracks, 0, `feed:${title}`)}
          className="shrink-0 rounded-[8px] bg-foreground/[0.07] px-2.5 py-1 text-[11.5px] font-semibold text-foreground/80 transition-colors hover:text-foreground"
        >
          Reproducir
        </button>
      </div>
      <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-5 md:px-8">
        {tracks.map((track, index) => (
          <button
            key={track.id}
            type="button"
            onClick={() => player().playTracks(tracks, index, `feed:${title}`)}
            className="w-[118px] shrink-0 text-left"
          >
            {track.coverUrl ? (
              <Cover src={track.coverUrl} alt="" className="aspect-square w-full rounded-[10px]" />
            ) : (
              <div className="aspect-square w-full rounded-[10px] bg-foreground/[0.05]" />
            )}
            <p className="mt-1.5 truncate text-[12.5px] font-medium">{track.title}</p>
            <p className="truncate text-[11.5px] text-muted-foreground">{track.artists}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
