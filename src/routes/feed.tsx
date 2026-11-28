import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Heart, Loader2, ListMusic, Send, Trash2, Users } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { EmptyState, Loading } from "@/components/app/Status";
import { useAuth } from "@/lib/auth/use-auth";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";
import { useSharedPlaylists } from "@/lib/social/queries";
import { StoriesBar } from "@/components/feed/StoriesBar";
import { UserBadges } from "@/components/social/UserBadges";
import { player } from "@/lib/player/engine";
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

export const Route = createFileRoute("/feed")({
  head: pageHead("Feed"),
  component: Feed,
});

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

function Feed() {
  const { user } = useAuth();
  const me = useMyProfile();
  const feed = useFeed();
  const playlists = useSharedPlaylists();
  const publish = usePublishPost();
  const remove = useDeletePost();
  const like = useTogglePostLike();
  const [body, setBody] = useState("");
  const [playlistId, setPlaylistId] = useState("");

  const isAdmin = me.data?.role === "admin";

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          Feed
        </h1>
        <p className="mt-1 text-[13px] text-white/45 md:text-[14px]">
          Lo que comparte la gente de Marea.
        </p>
        <Link
          to="/people"
          className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <Users className="size-3.5" /> Ver personas
        </Link>
      </div>

      <StoriesBar />

      <form
        className="mx-5 mt-5 rounded-[16px] border border-white/[0.07] bg-white/[0.02] p-4 md:mx-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (!body.trim() && !playlistId) return;
          publish.mutate(
            { body, playlistId: playlistId || null },
            {
              onSuccess: () => {
                setBody("");
                setPlaylistId("");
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
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={playlistId}
            onChange={(event) => setPlaylistId(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-[9px] border border-white/10 bg-white/[0.04] px-2 text-[13px] outline-none"
          >
            <option value="">Sin lista adjunta</option>
            {playlists.data?.map((playlist) => (
              <option key={playlist.id} value={playlist.id}>
                {playlist.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={publish.isPending || (!body.trim() && !playlistId)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
          >
            {publish.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            Publicar
          </button>
        </div>
      </form>

      <Suggestions />

      {feed.isLoading ? (
        <Loading />
      ) : feed.data?.length ? (
        <ul className="mx-5 mt-5 space-y-3 md:mx-8">
          {feed.data.map((post) => {
            const mine = post.user_id === user?.id;
            const canDelete = mine || isAdmin;
            return (
              <li
                key={post.id}
                className="rounded-[16px] border border-white/[0.07] bg-white/[0.02] p-4"
              >
                <div className="flex items-center gap-3">
                  <Link
                    to="/u/$username"
                    params={{ username: post.username }}
                    className="flex min-w-0 items-center gap-3"
                  >
                    {post.avatar_url ? (
                      <Cover src={post.avatar_url} alt="" round className="size-9" />
                    ) : (
                      <span className="flex size-9 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c9dd93,#70864a)] text-[12px] font-bold text-[#14180e]">
                        {(post.display_name || post.username).slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold">
                          {post.display_name || post.username}
                        </span>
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
                      className="ml-auto inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground"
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

                {post.playlist_id && (
                  <Link
                    to="/shared/$id"
                    params={{ id: post.playlist_id }}
                    className="mt-3 inline-flex items-center gap-2 rounded-[10px] border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[12.5px] font-medium transition-colors hover:bg-white/[0.07]"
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
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mx-5 md:mx-8">
          <EmptyState
            icon={<Users className="size-5" />}
            title="El feed está vacío"
            text="Publica algo o comparte una lista para empezar."
          />
        </div>
      )}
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
          className="shrink-0 rounded-[8px] bg-white/[0.07] px-2.5 py-1 text-[11.5px] font-semibold text-white/80 transition-colors hover:text-white"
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
              <div className="aspect-square w-full rounded-[10px] bg-white/[0.05]" />
            )}
            <p className="mt-1.5 truncate text-[12.5px] font-medium">{track.title}</p>
            <p className="truncate text-[11.5px] text-muted-foreground">{track.artists}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
