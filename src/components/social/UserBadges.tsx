import {
  BadgeCheck,
  Bookmark,
  Compass,
  Crown,
  Flame,
  Gift,
  Layers,
  ListMusic,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  badgesForProfile,
  isVerified,
  orderedBadges,
  rankForBadges,
  showcaseBadges,
  type BadgeDefinition,
  type BadgeIcon,
  type BadgeProfile,
  type RankDefinition,
} from "@/lib/social/badges";
import { cn } from "@/lib/utils";

const ICONS: Record<BadgeIcon, LucideIcon> = {
  shield: ShieldCheck,
  flame: Flame,
  crown: Crown,
  verified: BadgeCheck,
  id: BadgeCheck,
  list: ListMusic,
  layers: Layers,
  users: Users,
  message: MessageCircle,
  compass: Compass,
  saved: Bookmark,
  gift: Gift,
  star: Sparkles,
};

export function BadgeGlyph({
  badge,
  className,
}: {
  badge: BadgeDefinition;
  className?: string | undefined;
}) {
  const Icon = ICONS[badge.icon];
  return <Icon className={cn("size-3.5", className)} style={{ color: badge.color }} />;
}

export function BadgeChip({
  badge,
  compact = false,
  className,
}: {
  badge: BadgeDefinition;
  compact?: boolean;
  className?: string | undefined;
}) {
  const Icon = ICONS[badge.icon];
  const isGold = badge.id === "og" || badge.id === "padrino";
  const isVerified = badge.id === "verificado";
  const isAdmin = badge.id === "admin";

  return (
    <span
      title={badge.description}
      aria-label={`${badge.label}: ${badge.description}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-[2px] text-[9px] font-bold uppercase leading-none tracking-[0.08em]",
        isGold && "shadow-[0_0_14px_rgba(245,194,107,0.18)]",
        isAdmin && "shadow-[0_0_14px_rgba(255,139,107,0.22)]",
        className,
      )}
      style={
        isAdmin
          ? {
              color: "#1b0f0c",
              borderColor: "#ff8b6b",
              background: "linear-gradient(135deg, #ffb49a, #ff8b6b)",
            }
          : isGold
            ? {
                color: "#1b160a",
                borderColor: "#f5c26b",
                background: "linear-gradient(135deg, #f8dc9a, #e9b45a)",
              }
            : isVerified
              ? {
                  color: "#0c1220",
                  borderColor: "#8fb7ff",
                  background: "linear-gradient(135deg, #bcd2ff, #8fb7ff)",
                }
              : {
                  color: badge.color,
                  borderColor: `${badge.color}4d`,
                  background: `${badge.color}14`,
                }
      }
    >
      <Icon className="size-2.5" strokeWidth={2.5} />
      {compact ? badge.short : badge.label}
    </span>
  );
}

export function RankChip({
  rank,
  className,
}: {
  rank: RankDefinition;
  className?: string | undefined;
}) {
  return (
    <span
      title={rank.blurb}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-1.5 py-[2px] text-[9px] font-semibold uppercase leading-none tracking-[0.1em]",
        className,
      )}
      style={{
        color: rank.color,
        borderColor: `${rank.color}38`,
        background: `${rank.color}0f`,
      }}
    >
      {rank.label}
    </span>
  );
}

export function VerifiedMark({
  profile,
  className,
}: {
  profile: BadgeProfile;
  className?: string;
}) {
  if (!isVerified(profile)) return null;
  return (
    <span
      title="Cuenta verificada con Discord"
      aria-label="Cuenta verificada con Discord"
      className={cn("inline-flex shrink-0 text-[#8fb7ff]", className)}
    >
      <BadgeCheck className="size-4" strokeWidth={2.4} />
    </span>
  );
}

export function UserBadges({
  profile,
  limit,
  showRank = false,
  className,
}: {
  profile: BadgeProfile;
  limit?: number | undefined;
  showRank?: boolean;
  className?: string | undefined;
}) {
  const ids = badgesForProfile(profile);
  const withBadges = { ...profile, badges: ids };
  const badges = limit ? showcaseBadges(withBadges, limit) : orderedBadges(ids);
  const rank = rankForBadges(ids);

  if (!badges.length && !showRank) return null;

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {showRank && <RankChip rank={rank} />}
      {badges.map((badge) => (
        <BadgeChip key={badge.id} badge={badge} compact={Boolean(limit)} />
      ))}
    </span>
  );
}
