import {
  BadgeCheck,
  Bookmark,
  Compass,
  Flame,
  Layers,
  ListMusic,
  MessageCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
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
  flame: Flame,
  id: BadgeCheck,
  list: ListMusic,
  layers: Layers,
  users: Users,
  message: MessageCircle,
  compass: Compass,
  saved: Bookmark,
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
  const isOg = badge.id === "og";

  return (
    <span
      title={badge.description}
      aria-label={`${badge.label}: ${badge.description}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-[2px] text-[9px] font-bold uppercase leading-none tracking-[0.08em]",
        isOg && "shadow-[0_0_14px_rgba(245,194,107,0.18)]",
        className,
      )}
      style={
        isOg
          ? {
              color: "#1b160a",
              borderColor: "#f5c26b",
              background: "linear-gradient(135deg, #f8dc9a, #e9b45a)",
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

export function UserBadges({
  profile,
  limit,
  showRank = false,
  className,
}: {
  profile: BadgeProfile;
  limit?: number;
  showRank?: boolean;
  className?: string | undefined;
}) {
  const badges = limit ? showcaseBadges(profile, limit) : orderedBadges(profile.badges);
  const rank = rankForBadges(profile.badges);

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
