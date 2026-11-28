export type BadgeId =
  | "og"
  | "identidad"
  | "primer_mix"
  | "curador"
  | "social"
  | "conversador"
  | "explorador"
  | "coleccionista";

export type BadgeIcon =
  "flame" | "id" | "list" | "layers" | "users" | "message" | "compass" | "saved";

export type BadgeMetric = "og" | "profile" | "playlists" | "posts" | "messages" | "likes" | "saved";

export interface BadgeDefinition {
  id: BadgeId;
  label: string;
  short: string;
  description: string;
  icon: BadgeIcon;
  color: string;
  metric: BadgeMetric;
  target: number;
  requirement: string;
}

export const BADGES: readonly BadgeDefinition[] = [
  {
    id: "og",
    label: "OG",
    short: "OG",
    description: "Tu cuenta existe desde antes de 2027.",
    icon: "flame",
    color: "#f5c26b",
    metric: "og",
    target: 1,
    requirement: "Cuenta creada antes del 1 de enero de 2027",
  },
  {
    id: "identidad",
    label: "Identidad",
    short: "ID",
    description: "Tienes avatar, bio y estado en tu perfil.",
    icon: "id",
    color: "#8fb7ff",
    metric: "profile",
    target: 3,
    requirement: "Completa avatar, bio (10+ caracteres) y estado",
  },
  {
    id: "primer_mix",
    label: "Primer mix",
    short: "MIX",
    description: "Creaste tu primera lista.",
    icon: "list",
    color: "#c9dd93",
    metric: "playlists",
    target: 1,
    requirement: "Crea tu primera lista",
  },
  {
    id: "curador",
    label: "Curador",
    short: "CUR",
    description: "Creaste tres listas.",
    icon: "layers",
    color: "#9de6d0",
    metric: "playlists",
    target: 3,
    requirement: "Crea 3 listas",
  },
  {
    id: "social",
    label: "Social",
    short: "POST",
    description: "Publicaste algo en el feed.",
    icon: "users",
    color: "#f0a6c8",
    metric: "posts",
    target: 1,
    requirement: "Publica en el feed",
  },
  {
    id: "conversador",
    label: "Conversador",
    short: "CHAT",
    description: "Enviaste veinticinco mensajes.",
    icon: "message",
    color: "#c9a7ff",
    metric: "messages",
    target: 25,
    requirement: "Envía 25 mensajes",
  },
  {
    id: "explorador",
    label: "Explorador",
    short: "EXP",
    description: "Diste me gusta a veinticinco canciones.",
    icon: "compass",
    color: "#7dd3fc",
    metric: "likes",
    target: 25,
    requirement: "Da me gusta a 25 canciones",
  },
  {
    id: "coleccionista",
    label: "Coleccionista",
    short: "COL",
    description: "Guardaste diez álbumes, artistas o listas.",
    icon: "saved",
    color: "#f4a261",
    metric: "saved",
    target: 10,
    requirement: "Guarda 10 álbumes, artistas o listas",
  },
];

export interface RankDefinition {
  id: "nuevo" | "oyente" | "explorador" | "curador" | "leyenda";
  label: string;
  min: number;
  color: string;
  blurb: string;
}

export const RANKS: readonly RankDefinition[] = [
  {
    id: "nuevo",
    label: "Nuevo",
    min: 0,
    color: "#9a9f93",
    blurb: "Tu marea acaba de empezar.",
  },
  {
    id: "oyente",
    label: "Oyente",
    min: 1,
    color: "#c9dd93",
    blurb: "Una etiqueta ya es tuya.",
  },
  {
    id: "explorador",
    label: "Explorador",
    min: 3,
    color: "#8fb7ff",
    blurb: "Ya conoces los rincones de Marea.",
  },
  {
    id: "curador",
    label: "Curador",
    min: 5,
    color: "#f0a6c8",
    blurb: "Tu huella se nota en la comunidad.",
  },
  {
    id: "leyenda",
    label: "Leyenda",
    min: 7,
    color: "#f5c26b",
    blurb: "Has completado casi todas las misiones.",
  },
];

export interface BadgeProfile {
  badges?: string[] | null;
  featured_badge?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: string | null;
}

export interface BadgeProgress {
  badges: string[];
  playlists: number;
  likes: number;
  saved: number;
  posts: number;
  messages: number;
  profile_complete: boolean;
  og: boolean;
}

export interface MissionState {
  current: number;
  target: number;
  done: boolean;
}

const NUEVO = RANKS[0] as RankDefinition;

export function isBadgeId(value: string): value is BadgeId {
  return BADGES.some((badge) => badge.id === value);
}

export function orderedBadges(badges: readonly string[] | null | undefined): BadgeDefinition[] {
  const earned = new Set(badges ?? []);
  return BADGES.filter((badge) => earned.has(badge.id));
}

function badgeCount(badges: readonly string[] | null | undefined): number {
  return new Set((badges ?? []).filter(isBadgeId)).size;
}

export function rankForBadges(badges: readonly string[] | null | undefined): RankDefinition {
  const count = badgeCount(badges);
  return [...RANKS].reverse().find((rank) => count >= rank.min) ?? NUEVO;
}

export function nextRankForBadges(
  badges: readonly string[] | null | undefined,
): RankDefinition | null {
  const count = badgeCount(badges);
  return RANKS.find((rank) => rank.min > count) ?? null;
}

// The compact chip row always starts with OG, then the badge the user chose
// to highlight. On the full profile every earned badge is shown in order.
export function showcaseBadges(profile: BadgeProfile, limit = 2): BadgeDefinition[] {
  const earned = orderedBadges(profile.badges);
  if (!earned.length) return [];

  const featured = earned.find((badge) => badge.id === profile.featured_badge);
  const ordered: BadgeId[] = [];
  if (earned.some((badge) => badge.id === "og")) ordered.push("og");
  if (featured && featured.id !== "og") ordered.push(featured.id);
  for (const badge of earned) {
    if (!ordered.includes(badge.id)) ordered.push(badge.id);
  }

  return ordered
    .slice(0, limit)
    .map((id) => earned.find((badge) => badge.id === id))
    .filter((badge): badge is BadgeDefinition => Boolean(badge));
}

export function missionProgress(
  badge: BadgeDefinition,
  progress: BadgeProgress | undefined,
  profile: BadgeProfile,
): MissionState {
  const earned = progress
    ? progress.badges.includes(badge.id)
    : (profile.badges ?? []).includes(badge.id);
  let current = 0;

  switch (badge.metric) {
    case "og": {
      const hasOg = progress ? progress.og : (profile.badges ?? []).includes("og");
      current = hasOg ? 1 : 0;
      break;
    }
    case "profile": {
      const bioComplete = (profile.bio?.trim().length ?? 0) >= 10;
      current = [profile.avatar_url, bioComplete, profile.status?.trim()].filter(Boolean).length;
      break;
    }
    case "playlists":
      current = progress?.playlists ?? 0;
      break;
    case "posts":
      current = progress?.posts ?? 0;
      break;
    case "messages":
      current = progress?.messages ?? 0;
      break;
    case "likes":
      current = progress?.likes ?? 0;
      break;
    case "saved":
      current = progress?.saved ?? 0;
      break;
  }

  return {
    current: Math.min(current, badge.target),
    target: badge.target,
    done: earned,
  };
}
