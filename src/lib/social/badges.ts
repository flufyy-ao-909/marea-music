export type BadgeId =
  | "admin"
  | "og"
  | "fundador"
  | "verificado"
  | "identidad"
  | "primer_mix"
  | "curador"
  | "social"
  | "conversador"
  | "explorador"
  | "coleccionista"
  | "invitador"
  | "padrino";

export type BadgeIcon =
  | "shield"
  | "flame"
  | "crown"
  | "verified"
  | "id"
  | "list"
  | "layers"
  | "users"
  | "message"
  | "compass"
  | "saved"
  | "gift"
  | "star";

export type BadgeMetric =
  | "admin"
  | "og"
  | "founder"
  | "verified"
  | "profile"
  | "playlists"
  | "posts"
  | "messages"
  | "likes"
  | "saved"
  | "invites";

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
    id: "admin",
    label: "Admin",
    short: "ADM",
    description: "Forma parte del equipo que mantiene Marea.",
    icon: "shield",
    color: "#ff8b6b",
    metric: "admin",
    target: 1,
    requirement: "Forma parte del equipo de Marea",
  },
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
    id: "fundador",
    label: "Fundador",
    short: "FND",
    description: "Estás entre las primeras cien cuentas de Marea.",
    icon: "crown",
    color: "#e9b45a",
    metric: "founder",
    target: 1,
    requirement: "Sé una de las primeras 100 cuentas",
  },
  {
    id: "verificado",
    label: "Verificado",
    short: "OK",
    description: "Vinculaste tu cuenta de Discord y el bot te verificó.",
    icon: "verified",
    color: "#8fb7ff",
    metric: "verified",
    target: 1,
    requirement: "Vincula Discord y verifícate con el bot",
  },
  {
    id: "identidad",
    label: "Identidad",
    short: "ID",
    description: "Tienes avatar, bio y estado en tu perfil.",
    icon: "id",
    color: "#9de6d0",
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
    color: "#a8e6b0",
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
  {
    id: "invitador",
    label: "Invitador",
    short: "INV",
    description: "Trajiste a tu primera persona a Marea.",
    icon: "star",
    color: "#a5e6d8",
    metric: "invites",
    target: 1,
    requirement: "Invita a 1 persona",
  },
  {
    id: "padrino",
    label: "Padrino",
    short: "PAD",
    description: "Diez personas entraron a Marea con tu código.",
    icon: "gift",
    color: "#f5c26b",
    metric: "invites",
    target: 10,
    requirement: "Invita a 10 personas",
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
    min: 2,
    color: "#c9dd93",
    blurb: "Ya tienes tus primeras etiquetas.",
  },
  {
    id: "explorador",
    label: "Explorador",
    min: 4,
    color: "#8fb7ff",
    blurb: "Ya conoces los rincones de Marea.",
  },
  {
    id: "curador",
    label: "Curador",
    min: 7,
    color: "#f0a6c8",
    blurb: "Tu huella se nota en la comunidad.",
  },
  {
    id: "leyenda",
    label: "Leyenda",
    min: 10,
    color: "#f5c26b",
    blurb: "Has completado casi todas las misiones.",
  },
];

export interface BadgeProfile {
  badges?: string[] | null;
  showcase_badges?: string[] | null;
  featured_badge?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: string | null;
  role?: string | null;
}

/**
 * The team tag follows the account role, so it shows even on a profile whose
 * badge list has not been synced yet (and on rows that only carry `role`).
 */
export function badgesForProfile(profile: BadgeProfile): string[] {
  const badges = [...(profile.badges ?? [])];
  if (profile.role === "admin" && !badges.includes("admin")) badges.unshift("admin");
  return badges;
}

export interface BadgeProgress {
  badges: string[];
  playlists: number;
  likes: number;
  saved: number;
  posts: number;
  messages: number;
  invites: number;
  profile_complete: boolean;
  og: boolean;
  founder: boolean;
  verified: boolean;
}

export interface MissionState {
  current: number;
  target: number;
  done: boolean;
}

// ---- avatar frames ----------------------------------------------------------

export interface ProfileFrame {
  id: string;
  label: string;
  /** CSS background used for the ring around the avatar. */
  gradient: string;
  /** Invitations one needs to unlock it. */
  minInvites: number;
}

export const FRAMES: readonly ProfileFrame[] = [
  {
    id: "none",
    label: "Sin marco",
    gradient: "transparent",
    minInvites: 0,
  },
  {
    id: "ola",
    label: "Ola",
    gradient: "linear-gradient(145deg, #c9dd93, #70864a)",
    minInvites: 0,
  },
  {
    id: "marea",
    label: "Marea",
    gradient: "linear-gradient(145deg, #8fb7ff, #4b5fa8)",
    minInvites: 1,
  },
  {
    id: "hielo",
    label: "Hielo",
    gradient: "linear-gradient(145deg, #bfe9ff, #7aa7d8 55%, #4a6f9c)",
    minInvites: 2,
  },
  {
    id: "coral",
    label: "Coral",
    gradient: "linear-gradient(145deg, #ffb59a, #ff8a5c 55%, #b4523f)",
    minInvites: 3,
  },
  {
    id: "aurora",
    label: "Aurora",
    gradient: "linear-gradient(145deg, #f0a6c8, #c9a7ff 55%, #8fb7ff)",
    minInvites: 5,
  },
  {
    id: "cometa",
    label: "Cometa",
    gradient: "linear-gradient(145deg, #f5c26b, #f4a261 55%, #e05d4b)",
    minInvites: 10,
  },
  {
    id: "prisma",
    label: "Prisma",
    gradient: "linear-gradient(145deg, #9de6d0, #8fb7ff 40%, #f0a6c8 72%, #f5c26b)",
    minInvites: 15,
  },
  {
    id: "corona",
    label: "Corona",
    gradient: "linear-gradient(145deg, #f8dc9a, #f5c26b 40%, #9de6d0)",
    minInvites: 20,
  },
  {
    id: "tinta",
    label: "Tinta",
    gradient: "linear-gradient(145deg, #d7ff5c, #7db84a 45%, #2f4a26)",
    minInvites: 30,
  },
];

export function frameById(id: string | null | undefined): ProfileFrame {
  return FRAMES.find((frame) => frame.id === id) ?? (FRAMES[0] as ProfileFrame);
}

export function unlockedFrames(invites: number): ProfileFrame[] {
  return FRAMES.filter((frame) => frame.minInvites <= invites);
}

// ---- invite rewards ---------------------------------------------------------

export interface InviteReward {
  at: number;
  title: string;
  description: string;
  frame?: string;
  accent?: string;
  badge?: BadgeId;
}

export const INVITE_REWARDS: readonly InviteReward[] = [
  {
    at: 1,
    title: "Primer eco",
    description: "Etiqueta Invitador y marco Marea para tu avatar.",
    frame: "marea",
    badge: "invitador",
  },
  {
    at: 3,
    title: "Ritmo propio",
    description: "Marco Coral y acento coral para tu perfil.",
    frame: "coral",
    accent: "#ff9a76",
  },
  {
    at: 5,
    title: "Marea crece",
    description: "Marco Aurora y el acento Aurora para tu perfil.",
    frame: "aurora",
    accent: "#c9a7ff",
  },
  {
    at: 10,
    title: "Padrino",
    description: "Etiqueta Padrino y marco Cometa exclusivo.",
    frame: "cometa",
    badge: "padrino",
  },
  {
    at: 20,
    title: "Leyenda de Marea",
    description: "Marco Corona y prioridad en las funciones nuevas.",
    frame: "corona",
  },
  {
    at: 30,
    title: "Marea infinita",
    description: "Marco Tinta, el más difícil de ver en la app.",
    frame: "tinta",
  },
];

export function nextInviteReward(count: number): InviteReward | null {
  return INVITE_REWARDS.find((reward) => reward.at > count) ?? null;
}

export function unlockedRewards(count: number): InviteReward[] {
  return INVITE_REWARDS.filter((reward) => reward.at <= count);
}

const NUEVO = RANKS[0] as RankDefinition;

export function isBadgeId(value: string): value is BadgeId {
  return BADGES.some((badge) => badge.id === value);
}

export function isVerified(profile: BadgeProfile): boolean {
  return (profile.badges ?? []).includes("verificado");
}

export function badgeById(value: string | null | undefined): BadgeDefinition | undefined {
  return value ? BADGES.find((badge) => badge.id === value) : undefined;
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

// Compact chips follow the user's selection, then fall back to OG and the
// highlighted badge. On the full profile every earned badge is shown in order.
export function showcaseBadges(profile: BadgeProfile, limit = 3): BadgeDefinition[] {
  const earned = orderedBadges(profile.badges);
  if (!earned.length) return [];

  const owned = new Set(earned.map((badge) => badge.id));
  const ordered: BadgeId[] = [];
  const push = (id: string | null | undefined) => {
    if (!id || !isBadgeId(id) || !owned.has(id) || ordered.includes(id)) return;
    ordered.push(id);
  };

  // The team tag always rides first so it is never hidden by the limit.
  push("admin");
  for (const id of profile.showcase_badges ?? []) push(id);
  if (!ordered.length) {
    push("og");
    push(profile.featured_badge);
  }
  for (const badge of earned) push(badge.id);

  return ordered
    .slice(0, limit)
    .map((id) => earned.find((badge) => badge.id === id))
    .filter((badge): badge is BadgeDefinition => Boolean(badge));
}

export function missionProgress(
  badge: BadgeDefinition,
  progress: BadgeProgress | undefined,
  profile: BadgeProfile,
  inviteCount = 0,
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
    case "founder": {
      const founder = progress ? progress.founder : (profile.badges ?? []).includes("fundador");
      current = founder ? 1 : 0;
      break;
    }
    case "verified": {
      const verified = progress ? progress.verified : (profile.badges ?? []).includes("verificado");
      current = verified ? 1 : 0;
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
    case "invites":
      current = progress?.invites ?? inviteCount;
      break;
  }

  return {
    current: Math.min(current, badge.target),
    target: badge.target,
    done: earned,
  };
}
