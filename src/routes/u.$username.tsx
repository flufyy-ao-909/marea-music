import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Check,
  ExternalLink,
  Gift,
  Link2,
  Loader2,
  Settings as SettingsIcon,
  Share2,
  UserCheck,
  UserPlus,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/app/UserAvatar";
import { EmptyState, Loading } from "@/components/app/Status";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useAuth } from "@/lib/auth/use-auth";
import {
  useFollowCounts,
  useIsFollowing,
  useProfile,
  useToggleFollow,
  useUserPublicPlaylists,
} from "@/lib/social/feed-queries";
import { useInviteStats } from "@/lib/social/invites-queries";
import { MissionsPanel } from "@/components/social/MissionsPanel";
import { UserBadges, VerifiedMark } from "@/components/social/UserBadges";
import { AvatarFrame } from "@/components/social/AvatarFrame";
import { cn } from "@/lib/utils";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [{ title: `@${params.username} — Marea` }],
  }),
  component: ProfilePageGated,
});

function ProfilePageGated() {
  return (
    <SocialAgeGate>
      <ProfilePage />
    </SocialAgeGate>
  );
}

function ProfilePage() {
  const { username } = Route.useParams();
  const { user } = useAuth();
  const query = useProfile(username);
  const lists = useUserPublicPlaylists(query.data?.id);
  const profile = query.data;
  const following = useIsFollowing(profile?.id);
  const counts = useFollowCounts(profile?.id);
  const toggleFollow = useToggleFollow();
  const invites = useInviteStats();
  const [copied, setCopied] = useState(false);

  if (query.isLoading) return <Loading />;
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
  const links =
    profile.profile_links?.length > 0
      ? profile.profile_links
      : profile.link_url
        ? [{ label: "", url: profile.link_url }]
        : [];

  const shareProfile = async () => {
    const url = `${window.location.origin}/u/${profile.username}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: profile.display_name || `@${profile.username}`,
          text: `Mira el perfil de @${profile.username} en Marea`,
          url,
        });
        return;
      } catch {
        // The person closed the share sheet: fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success("Enlace del perfil copiado");
    } catch {
      toast.error("No se pudo copiar el enlace.");
    }
  };

  return (
    <div className="pb-10">
      <div className="relative h-40 w-full overflow-hidden md:h-52">
        {profile.banner_url ? (
          <img src={profile.banner_url} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div
            className="size-full"
            style={{
              background: `radial-gradient(120% 150% at 12% 0%, ${accent}5c 0%, transparent 55%), radial-gradient(90% 120% at 85% 8%, ${accent}26 0%, transparent 62%), linear-gradient(135deg, ${accent}33 0%, rgba(11,12,10,0.25) 55%, rgba(11,12,10,0.92) 100%)`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-card via-card/40 to-transparent" />
      </div>

      <div className="relative -mt-12 px-5 md:px-8">
        <div className="flex items-end gap-4">
          <AvatarFrame frameId={profile.avatar_frame} pad={7} className="shrink-0">
            <UserAvatar
              src={profile.avatar_url}
              name={profile.display_name || profile.username}
              accent={accent}
              alt={profile.display_name || profile.username}
              className="size-24 text-[32px] shadow-2xl md:size-28"
            />
          </AvatarFrame>

          <div className="mb-1 flex flex-wrap items-center gap-2">
            {mine ? (
              <Link
                to="/settings"
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-foreground/10 bg-foreground/[0.05] px-3 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                <SettingsIcon className="size-3.5" /> Editar perfil
              </Link>
            ) : (
              <button
                type="button"
                onClick={() =>
                  toggleFollow.mutate({ userId: profile.id, following: !following.data })
                }
                disabled={toggleFollow.isPending}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3.5 text-[12.5px] font-semibold transition-colors disabled:opacity-50",
                  following.data
                    ? "border border-foreground/10 bg-foreground/[0.05] text-muted-foreground hover:text-foreground"
                    : "bg-headline text-background",
                )}
              >
                {toggleFollow.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : following.data ? (
                  <UserCheck className="size-3.5" />
                ) : (
                  <UserPlus className="size-3.5" />
                )}
                {following.data ? "Siguiendo" : "Seguir"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void shareProfile()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-foreground/10 bg-foreground/[0.05] px-3 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {copied ? (
                <Check className="size-3.5 text-accent" />
              ) : (
                <Share2 className="size-3.5" />
              )}
              {copied ? "Copiado" : "Compartir"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[30px] font-bold tracking-[-0.04em] md:text-[38px]">
            {profile.display_name || profile.username}
          </h1>
          <VerifiedMark profile={profile} />
          <UserBadges profile={profile} showRank className="max-w-full" />
        </div>
        <p className="mt-0.5 text-[13.5px] text-muted-foreground">
          @{profile.username}
          {profile.pronouns && <span className="text-foreground/30"> · {profile.pronouns}</span>}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground/70">
          <span>
            <span className="font-semibold tabular-nums text-foreground/75">
              {counts.data?.followers ?? 0}
            </span>{" "}
            seguidores
          </span>
          <span>
            <span className="font-semibold tabular-nums text-foreground/75">
              {counts.data?.following ?? 0}
            </span>{" "}
            siguiendo
          </span>
          <span>
            <span className="font-semibold tabular-nums text-foreground/75">
              {lists.data?.length ?? 0}
            </span>{" "}
            listas públicas
          </span>
          {profile.discord_username && (
            <span className="text-[#8fb7ff]">Discord · {profile.discord_username}</span>
          )}
        </div>

        {profile.status && (
          <p className="mt-1.5 text-[13px] font-medium" style={{ color: accent }}>
            {profile.status}
          </p>
        )}

        {links.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {links.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-foreground/[0.09] bg-foreground/[0.04] px-3 py-1.5 text-[12px] text-foreground/75 transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
              >
                <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">
                  {link.label || link.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
                </span>
                <ExternalLink className="size-3 shrink-0 opacity-50" />
              </a>
            ))}
          </div>
        )}

        {profile.bio && (
          <p className="mt-3 max-w-xl whitespace-pre-wrap text-[13.5px] leading-relaxed text-foreground/75">
            {profile.bio}
          </p>
        )}

        {mine && (
          <Link
            to="/invite"
            className="mt-3 inline-flex items-center gap-2 rounded-[12px] border border-accent/20 bg-accent/[0.06] px-3 py-2 text-[12px] text-accent transition-colors hover:bg-accent/[0.1]"
          >
            <Gift className="size-3.5" />
            {invites.data?.count
              ? `${invites.data.count} personas han llegado con tu código · ver premios`
              : "Comparte tu código y desbloquea personalización"}
          </Link>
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
