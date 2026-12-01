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
  /** Relleno del aro; un cónico da el giro tipo decoración de Discord. */
  ring: string;
  /** Color del canto y del brillo. */
  edge: string;
  /** Invitations one needs to unlock it. */
  minInvites: number;
  /** Material: cambia cómo se anima y qué ornamento lleva. */
  animated?: "spin" | "pulse" | "none";
  ornament?: "spark" | "crown";
  /** Se muestra en el selector solo si el perfil puede guardarlo. */
  selectable?: boolean;
}

export const FRAMES: readonly ProfileFrame[] = [
  {
    id: "none",
    label: "Sin marco",
    gradient: "transparent",
    ring: "transparent",
    edge: "transparent",
    minInvites: 0,
  },
  {
    id: "ola",
    label: "Ola",
    gradient: "conic-gradient(from 210deg, #70864a, #c9dd93, #eef7c9, #c9dd93, #70864a)",
    ring: "conic-gradient(from 210deg, #5d7339, #c9dd93 22%, #f2ffcf 42%, #a9c46a 60%, #5d7339)",
    edge: "#dff0a8",
    minInvites: 0,
    animated: "spin",
    selectable: true,
  },
  {
    id: "marea",
    label: "Marea",
    gradient: "conic-gradient(from 160deg, #35508f, #8fb7ff, #dbe8ff, #5b7fd4, #35508f)",
    ring: "conic-gradient(from 160deg, #2f4685, #8fb7ff 24%, #e8f1ff 44%, #5b7fd4 62%, #2f4685)",
    edge: "#b7d0ff",
    minInvites: 1,
    animated: "spin",
    selectable: true,
  },
  {
    id: "hielo",
    label: "Hielo",
    gradient: "conic-gradient(from 20deg, #4a6f9c, #bfe9ff, #ffffff, #9fd4f2, #4a6f9c)",
    ring: "conic-gradient(from 20deg, #3d5d85, #bfe9ff 20%, #ffffff 38%, #8dc8ea 58%, #3d5d85)",
    edge: "#e6f7ff",
    minInvites: 2,
    animated: "spin",
    ornament: "spark",
  },
  {
    id: "coral",
    label: "Coral",
    gradient: "conic-gradient(from 300deg, #b4523f, #ffb59a, #ffe6d8, #ff8a5c, #b4523f)",
    ring: "conic-gradient(from 300deg, #a4482f, #ffb59a 22%, #ffe9dd 42%, #ff8a5c 64%, #a4482f)",
    edge: "#ffc2a8",
    minInvites: 3,
    animated: "pulse",
    ornament: "spark",
  },
  {
    id: "aurora",
    label: "Aurora",
    gradient: "conic-gradient(from 100deg, #8fb7ff, #c9a7ff, #f0a6c8, #9de6d0, #8fb7ff)",
    ring: "conic-gradient(from 100deg, #6f8fd6, #c9a7ff 20%, #ffd0e6 38%, #9de6d0 58%, #6f8fd6)",
    edge: "#e3c8ff",
    minInvites: 5,
    animated: "spin",
  },
  {
    id: "bruma",
    label: "Bruma",
    gradient: "conic-gradient(from 75deg, #4c5a58, #a7c4bd, #eef7f3, #86a8a0, #4c5a58)",
    ring: "conic-gradient(from 75deg, #46534f, #a7c4bd 24%, #f2fbf7 44%, #7f9c94 64%, #46534f)",
    edge: "#d6fff2",
    minInvites: 7,
    animated: "pulse",
    ornament: "spark",
    selectable: true,
  },
  {
    id: "cometa",
    label: "Cometa",
    gradient: "conic-gradient(from 250deg, #b4682f, #f5c26b, #fff4cd, #f4a261, #b4682f)",
    ring: "conic-gradient(from 250deg, #a55b26, #f5c26b 18%, #fff8dc 36%, #f4a261 62%, #a55b26)",
    edge: "#ffe3a3",
    minInvites: 10,
    animated: "spin",
    ornament: "spark",
  },
  {
    id: "prisma",
    label: "Prisma",
    gradient: "conic-gradient(from 0deg, #9de6d0, #8fb7ff, #c9a7ff, #f0a6c8, #f5c26b, #9de6d0)",
    ring: "conic-gradient(from 0deg, #9de6d0 0%, #8fb7ff 18%, #c9a7ff 36%, #f0a6c8 54%, #f5c26b 74%, #9de6d0 100%)",
    edge: "#d9fff4",
    minInvites: 15,
    animated: "spin",
    ornament: "spark",
  },
  {
    id: "corona",
    label: "Corona",
    gradient: "conic-gradient(from 180deg, #9c7526, #f8dc9a, #fffbe8, #f5c26b, #9c7526)",
    ring: "conic-gradient(from 180deg, #8f6a1f, #f8dc9a 22%, #fffdf0 40%, #e9b45a 62%, #8f6a1f)",
    edge: "#ffeeb4",
    minInvites: 20,
    animated: "none",
    ornament: "crown",
  },
  {
    id: "medusa",
    label: "Medusa",
    gradient: "conic-gradient(from 240deg, #2f2a6b, #7fd8ff, #d9c6ff, #6a5bd6, #2f2a6b)",
    ring: "conic-gradient(from 240deg, #262157, #7fd8ff 20%, #e6dcff 40%, #6a5bd6 62%, #262157)",
    edge: "#c9f2ff",
    minInvites: 25,
    animated: "spin",
    ornament: "spark",
    selectable: true,
  },
  {
    id: "tinta",
    label: "Tinta",
    gradient: "conic-gradient(from 40deg, #1d2a19, #7db84a, #d7ff5c, #4d7a33, #1d2a19)",
    ring: "conic-gradient(from 40deg, #16210f, #7db84a 20%, #e4ff8a 40%, #4d7a33 64%, #16210f)",
    edge: "#c9f36b",
    minInvites: 30,
    animated: "spin",
    ornament: "spark",
  },
  {
    id: "faro",
    label: "Faro",
    gradient: "conic-gradient(from 200deg, #9c2f3a, #ffd9d6, #fffdf8, #ff7a6f, #9c2f3a)",
    ring: "conic-gradient(from 200deg, #8d2a34, #ffd9d6 22%, #fffdf8 40%, #ff7a6f 62%, #8d2a34)",
    edge: "#ffe3da",
    minInvites: 50,
    animated: "none",
    ornament: "crown",
    selectable: true,
  },
];

/**
 * Marcos que la base de datos acepta hoy; el resto se oculta en el selector, así
 * que nadie elige uno que la base vaya a devolver a "none". Bruma, Medusa y
 * Faro se añaden a esta lista en cuanto se aplique la migración
 * `20261201120000_founder_frames.sql` (`npx supabase db push`).
 */
export const STORABLE_FRAMES: readonly string[] = [
  "none",
  "ola",
  "marea",
  "hielo",
  "coral",
  "aurora",
  "cometa",
  "prisma",
  "corona",
  "tinta",
];

export function frameById(id: string | null | undefined): ProfileFrame {
  return FRAMES.find((frame) => frame.id === id) ?? (FRAMES[0] as ProfileFrame);
}

export function unlockedFrames(invites: number): ProfileFrame[] {
  return FRAMES.filter(
    (frame) =>
      frame.minInvites <= invites && (!frame.selectable || STORABLE_FRAMES.includes(frame.id)),
  );
}

// ---- invite rewards ---------------------------------------------------------

export interface InviteReward {
  at: number;
  title: string;
  description: string;
  frame?: string;
  accent?: string;
  badge?: BadgeId;
  /** Rewards the team hands over by hand (Discord role, early access). */
  manual?: string;
}

export const INVITE_REWARDS: readonly InviteReward[] = [
  {
    at: 1,
    title: "Primer eco",
    description: "Etiqueta Invitador y marco Marea en tu avatar.",
    frame: "marea",
    badge: "invitador",
  },
  {
    at: 2,
    title: "Costumbre",
    description: "Marco Hielo con destello: el primer aro animado de la escalera.",
    frame: "hielo",
  },
  {
    at: 3,
    title: "Ritmo propio",
    description: "Marco Coral que respira, con acento coral para tu perfil.",
    frame: "coral",
    accent: "#ff9a76",
  },
  {
    at: 5,
    title: "Marea crece",
    description: "Marco Aurora animado y tu nombre en la lista de Embajadores.",
    frame: "aurora",
    manual: "Rol Embajador en Discord",
  },
  {
    at: 7,
    title: "Bruma",
    description: "Marco Bruma, un aro lento color sal que no se ve en las capturas.",
    frame: "bruma",
  },
  {
    at: 10,
    title: "Padrino",
    description: "Etiqueta Padrino, marco Cometa y acceso anticipado a lo siguiente.",
    frame: "cometa",
    badge: "padrino",
    manual: "Acceso anticipado a funciones nuevas",
  },
  {
    at: 15,
    title: "Prisma",
    description: "Marco Prisma de seis colores y tu etiqueta de invitador destacada en el perfil.",
    frame: "prisma",
  },
  {
    at: 20,
    title: "Leyenda de Marea",
    description: "Marco Corona con puntas y mención fija en la página de lanzamiento.",
    frame: "corona",
    manual: "Mención en la campaña de lanzamiento",
  },
  {
    at: 25,
    title: "Medusa",
    description: "Marco Medusa, violeta y cian, de los que aparecen una vez cada temporada.",
    frame: "medusa",
  },
  {
    at: 30,
    title: "Marea infinita",
    description:
      "Marco Tinta, el más raro de la primera temporada, y tu código en el ranking para siempre.",
    frame: "tinta",
  },
  {
    at: 50,
    title: "Faro",
    description: "Marco Faro con puntas y una de las cincuenta sillas de la comunidad.",
    frame: "faro",
    manual: "Rol Fundador de la comunidad en Discord",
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
