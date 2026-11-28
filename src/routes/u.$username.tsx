import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, ExternalLink, Settings as SettingsIcon, UserRound } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { EmptyState, Loading } from "@/components/app/Status";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useAuth } from "@/lib/auth/use-auth";
import { useProfile, useUserPublicPlaylists } from "@/lib/social/feed-queries";
import { MissionsPanel } from "@/components/social/MissionsPanel";
import { UserBadges } from "@/components/social/UserBadges";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [{ title: `@${params.username} — Marea` }],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { username } = Route.useParams();
  const { user } = useAuth();
  const query = useProfile(username);
  const lists = useUserPublicPlaylists(query.data?.id);

  if (query.isLoading) return <Loading />;
  const profile = query.data;
  if (!profile) {
    return (
      <div className="px-5 py-10 md:px-8">
        <EmptyState
          icon={<UserRound className="size-5" />}
          title="Perfil no encontrado"
          text="Puede que ese usuario haya cambiado de nombre."
        />
      </div>
    );
  }

  const accent = profile.accent || "#c9dd93";
  const mine = profile.id === user?.id;
  const linkLabel = profile.link_url
    ? profile.link_url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")
    : "";

  return (
    <div className="pb-10">
      <div className="relative h-40 w-full overflow-hidden md:h-52">
        {profile.banner_url ? (
          <img src={profile.banner_url} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div
            className="size-full"
            style={{
              background: `linear-gradient(135deg, ${accent}44 0%, rgba(11,12,10,0.2) 55%, rgba(11,12,10,0.9) 100%)`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080908] via-[#080908]/40 to-transparent" />
      </div>

      <div className="relative -mt-12 px-5 md:px-8">
        <div className="flex items-end gap-4">
          <div
            className="shrink-0 rounded-full p-[2px]"
            style={{ background: `linear-gradient(145deg, ${accent}, #70864a)` }}
          >
            {profile.avatar_url ? (
              <Cover
                src={profile.avatar_url}
                alt={profile.display_name || profile.username}
                round
                className="size-24 border-[3px] border-[#080908] shadow-2xl md:size-28"
              />
            ) : (
              <span
                className="flex size-24 items-center justify-center rounded-full border-[3px] border-[#080908] text-[32px] font-bold text-[#14180e] shadow-2xl md:size-28"
                style={{ background: `linear-gradient(145deg, ${accent}, #70864a)` }}
              >
                {(profile.display_name || profile.username).slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          {mine && (
            <Link
              to="/settings"
              className="mb-2 inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-white/10 bg-white/[0.05] px-3 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <SettingsIcon className="size-3.5" /> Editar perfil
            </Link>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[30px] font-bold tracking-[-0.04em] md:text-[38px]">
            {profile.display_name || profile.username}
          </h1>
          <UserBadges profile={profile} showRank className="max-w-full" />
          {profile.role === "admin" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent">
              <BadgeCheck className="size-3.5" /> Admin
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[13.5px] text-muted-foreground">
          @{profile.username}
          {profile.pronouns && <span className="text-white/30"> · {profile.pronouns}</span>}
        </p>
        {profile.status && (
          <p className="mt-1.5 text-[13px] font-medium" style={{ color: accent }}>
            {profile.status}
          </p>
        )}
        {profile.link_url && (
          <a
            href={profile.link_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex max-w-full items-center gap-1.5 text-[12.5px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            <ExternalLink className="size-3.5 shrink-0" />
            <span className="truncate">{linkLabel}</span>
          </a>
        )}
        {profile.bio && (
          <p className="mt-3 max-w-xl whitespace-pre-wrap text-[13.5px] leading-relaxed text-white/75">
            {profile.bio}
          </p>
        )}
      </div>

      {mine && <MissionsPanel profile={profile} />}

      {lists.data?.length ? (
        <Section title="Listas públicas">
          <Shelf>
            {lists.data.map((playlist) => (
              <MediaCard
                key={playlist.id}
                link={{ to: "/shared/$id", params: { id: playlist.id } }}
                cover={playlist.cover_url ?? undefined}
                title={playlist.title}
                subtitle={`${playlist.track_count} canciones`}
                size="lg"
              />
            ))}
          </Shelf>
        </Section>
      ) : (
        <div className="px-5 pt-6 md:px-8">
          <EmptyState
            icon={<UserRound className="size-5" />}
            title="Sin listas públicas"
            text="Cuando comparta una lista pública aparecerá aquí."
          />
        </div>
      )}
    </div>
  );
}
