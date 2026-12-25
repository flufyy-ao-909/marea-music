import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { uploadProfileImage, type ProfileLink } from "@/lib/social/feed";
import { useMyProfile, useUpdateProfile } from "@/lib/social/feed-queries";
import { useInviteStats } from "@/lib/social/invites-queries";
import {
  FRAMES,
  STORABLE_FRAMES,
  orderedBadges,
  unlockedFrames,
  type BadgeId,
} from "@/lib/social/badges";
import { processProfileImage } from "@/lib/social/image";
import { BadgeGlyph, UserBadges } from "@/components/social/UserBadges";
import { AvatarFrame, framePadding } from "@/components/social/AvatarFrame";
import { UserAvatar } from "@/components/app/UserAvatar";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground/25";

const ACCENTS = [
  "#c9dd93",
  "#8fb7ff",
  "#f0a6c8",
  "#f5c26b",
  "#9de6d0",
  "#c9a7ff",
  "#ff9a76",
  "#7fe0c8",
  "#ffe08a",
  "#a8b6ff",
  "#ff8f8f",
  "#d9c2ff",
];

const STATUS_PRESETS = [
  "Escuchando mucho indie últimamente",
  "En modo chill",
  "Buscando canciones nuevas",
  "Modo fiesta activado",
  "Trabajando con música de fondo",
];

function linksOf(value: ProfileLink[] | null | undefined): ProfileLink[] {
  return (value ?? [])
    .slice(0, 4)
    .map((link) => ({ label: link.label ?? "", url: link.url ?? "" }));
}

export function ProfileEditor() {
  const profile = useMyProfile();
  const update = useUpdateProfile();
  const invites = useInviteStats();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [status, setStatus] = useState("");
  const [accent, setAccent] = useState("#c9dd93");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [pronouns, setPronouns] = useState("");
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [frame, setFrame] = useState("none");
  const [showcase, setShowcase] = useState<BadgeId[]>([]);
  const [featuredBadge, setFeaturedBadge] = useState<BadgeId | "">("");
  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);
  const [dragging, setDragging] = useState<"avatar" | "banner" | null>(null);
  const avatarInput = useRef<HTMLInputElement | null>(null);
  const bannerInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const data = profile.data;
    if (!data) return;
    setDisplayName(data.display_name ?? "");
    setUsername(data.username ?? "");
    setBio(data.bio ?? "");
    setStatus(data.status ?? "");
    setAccent(data.accent || "#c9dd93");
    setAvatarUrl(data.avatar_url ?? "");
    setBannerUrl(data.banner_url ?? "");
    setPronouns(data.pronouns ?? "");
    setLinks(
      linksOf(data.profile_links).length
        ? linksOf(data.profile_links)
        : data.link_url
          ? [{ label: "", url: data.link_url }]
          : [],
    );
    setFrame(STORABLE_FRAMES.includes(data.avatar_frame ?? "") ? (data.avatar_frame ?? "none") : "none");
    setShowcase(
      (data.showcase_badges ?? []).filter((id): id is BadgeId => Boolean(id)) as BadgeId[],
    );
    setFeaturedBadge((data.featured_badge as BadgeId | null) ?? "");
  }, [profile.data]);

  const data = profile.data;
  const earned = orderedBadges(data?.badges);
  const inviteCount = invites.data?.count ?? 0;
  const frames = unlockedFrames(inviteCount);

  const save = () => {
    const cleanLinks = links
      .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
      .filter((link) => link.url.length > 0);
    const bad = cleanLinks.find((link) => !/^https?:\/\/[^\s]+$/i.test(link.url));
    if (bad) {
      toast.error("Cada enlace debe empezar por http:// o https://.");
      return;
    }
    update.mutate({
      display_name: displayName,
      username,
      bio,
      status,
      accent,
      avatar_url: avatarUrl,
      banner_url: bannerUrl,
      pronouns,
      link_url: cleanLinks[0]?.url ?? null,
      profile_links: cleanLinks,
      avatar_frame: frame,
      showcase_badges: showcase,
      featured_badge: featuredBadge || null,
    });
  };

  const pick = async (file: File | undefined, kind: "avatar" | "banner") => {
    if (!file) return;
    setUploading(kind);
    try {
      const processed = await processProfileImage(file, kind);
      const url = await uploadProfileImage(processed, kind);
      if (kind === "avatar") {
        setAvatarUrl(url);
        update.mutate({ avatar_url: url });
      } else {
        setBannerUrl(url);
        update.mutate({ banner_url: url });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir la imagen.");
    } finally {
      setUploading(null);
      setDragging(null);
    }
  };

  const clearImage = (kind: "avatar" | "banner") => {
    if (kind === "avatar") {
      setAvatarUrl("");
      update.mutate({ avatar_url: null });
    } else {
      setBannerUrl("");
      update.mutate({ banner_url: null });
    }
  };

  const shareProfile = async () => {
    const handle = username.trim();
    if (!handle) {
      toast.info("Elige un usuario antes de compartir tu perfil.");
      return;
    }
    const url = `${window.location.origin}/u/${handle}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: displayName || `@${handle}`,
          text: "Mi perfil en Marea",
          url,
        });
        return;
      } catch {
        // The person closed the share sheet: fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace del perfil copiado");
    } catch {
      toast.error("No se pudo copiar el enlace.");
    }
  };

  const toggleShowcase = (id: BadgeId) => {
    setShowcase((current) => {
      if (current.includes(id)) return current.filter((badge) => badge !== id);
      if (current.length >= 5) {
        toast.info("Puedes mostrar hasta 5 etiquetas. Quita una para añadir otra.");
        return current;
      }
      return [...current, id];
    });
  };

  const updateLink = (index: number, patch: Partial<ProfileLink>) => {
    setLinks((current) =>
      current.map((link, position) => (position === index ? { ...link, ...patch } : link)),
    );
  };

  const previewProfile = data
    ? { ...data, featured_badge: featuredBadge || null, showcase_badges: showcase }
    : null;

  return (
    <div className="px-4 py-3.5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void shareProfile()}
          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.07] px-2.5 text-[12px] font-medium text-foreground/85 transition-colors hover:bg-foreground/[0.12] hover:text-foreground"
        >
          <Share2 className="size-3.5" /> Compartir perfil
        </button>
        {username.trim() && (
          <Link
            to="/u/$username"
            params={{ username: username.trim() }}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.04] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ExternalLink className="size-3.5" /> Ver cómo queda
          </Link>
        )}
        <span className="ml-auto text-[11px] text-muted-foreground/70">
          La foto sustituye a la inicial en toda la app
        </span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div
            className="shrink-0"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging("avatar");
            }}
            onDragLeave={() => setDragging(null)}
            onDrop={(event) => {
              event.preventDefault();
              void pick(event.dataTransfer.files?.[0], "avatar");
            }}
          >
            <AvatarFrame frameId={frame} pad={framePadding("lg")}>
              <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              className={cn(
                "group relative flex size-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#0b0d0a] bg-foreground/[0.05] transition",
                dragging === "avatar" && "ring-2 ring-accent",
              )}
              aria-label="Cambiar avatar"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-5 text-muted-foreground" />
              )}
              {uploading === "avatar" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/60">
                  <Loader2 className="size-5 animate-spin" />
                </span>
              )}
              </button>
            </AvatarFrame>
          </div>
          {avatarUrl && (
            <button
              type="button"
              onClick={() => clearImage("avatar")}
              className="inline-flex size-7 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground transition-colors hover:bg-foreground/[0.12] hover:text-foreground"
              aria-label="Quitar avatar"
            >
              <X className="size-3.5" />
            </button>
          )}
          <input
            ref={avatarInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void pick(event.target.files?.[0], "avatar")}
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">Avatar y portada</p>
          <p className="text-[11.5px] text-muted-foreground">
            Arrastra una imagen o elige un archivo. La recortamos sola: avatar cuadrado y portada
            3:1 (máx. 5 MB).
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.07] px-2.5 text-[12px] font-medium"
            >
              <ImagePlus className="size-3.5" /> Avatar
            </button>
            <button
              type="button"
              onClick={() => bannerInput.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.07] px-2.5 text-[12px] font-medium"
            >
              {uploading === "banner" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ImagePlus className="size-3.5" />
              )}
              Portada
            </button>
            {bannerUrl && (
              <button
                type="button"
                onClick={() => clearImage("banner")}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.04] px-2.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <Trash2 className="size-3.5" /> Quitar portada
              </button>
            )}
          </div>
          <input
            ref={bannerInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void pick(event.target.files?.[0], "banner")}
          />
        </div>
      </div>

      <div
        className={cn(
          "mt-3 h-24 w-full overflow-hidden rounded-[10px] border border-foreground/10 transition",
          dragging === "banner" ? "border-accent/60 ring-2 ring-accent/40" : "border-dashed",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging("banner");
        }}
        onDragLeave={() => setDragging(null)}
        onDrop={(event) => {
          event.preventDefault();
          void pick(event.dataTransfer.files?.[0], "banner");
        }}
      >
        {bannerUrl ? (
          <img src={bannerUrl} alt="" className="size-full object-cover" />
        ) : (
          <button
            type="button"
            onClick={() => bannerInput.current?.click()}
            className="flex size-full flex-col items-center justify-center gap-1 text-[11.5px] text-muted-foreground"
          >
            <ImagePlus className="size-4" />
            Suelta aquí tu portada (1500×500)
          </button>
        )}
      </div>

      {previewProfile && (
        <div className="mt-3">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Así se verá</span>
          <div className="overflow-hidden rounded-[14px] border border-foreground/[0.08] bg-card">
            <div
              className="h-16 w-full"
              style={
                bannerUrl
                  ? {
                      backgroundImage: `url(${bannerUrl})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : {
                      background: `linear-gradient(135deg, ${accent}55 0%, rgba(11,12,10,0.45) 58%, rgba(11,12,10,0.95) 100%)`,
                    }
              }
            />
            <div className="relative px-3 pb-3">
              <div className="-mt-6 flex items-end gap-2.5">
                <AvatarFrame frameId={frame} pad={framePadding("md")}>
                  <UserAvatar
                    src={avatarUrl}
                    name={displayName || username}
                    accent={accent}
                    className="size-12 text-[15px]"
                  />
                </AvatarFrame>
                <div className="min-w-0 pb-0.5">
                  <p className="truncate text-[13px] font-semibold">
                    {displayName || username || "Tu nombre"}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="truncate text-[10.5px] text-muted-foreground">
                      @{username || "usuario"}
                      {pronouns ? ` · ${pronouns}` : ""}
                    </span>
                    <UserBadges profile={previewProfile} limit={3} showRank />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Nombre visible</span>
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={60}
            placeholder="Cómo te verán los demás"
            className={field}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Usuario</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-muted-foreground">
              @
            </span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value.toLowerCase())}
              maxLength={24}
              placeholder="tu_usuario"
              className={`${field} pl-7`}
            />
          </div>
        </label>
      </div>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Estado</span>
        <input
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          maxLength={80}
          placeholder="Escuchando… algo que diga cómo vas"
          className={field}
        />
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {STATUS_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setStatus(preset)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                status === preset
                  ? "border-foreground/30 bg-foreground/[0.1] text-foreground"
                  : "border-foreground/10 bg-foreground/[0.03] text-muted-foreground hover:text-foreground",
              )}
            >
              {preset}
            </button>
          ))}
        </span>
      </label>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Bio</span>
        <textarea
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={280}
          rows={3}
          placeholder="Cuenta algo de ti o de tu música"
          className="w-full resize-none rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-3 py-2 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground/25"
        />
        <span className="mt-1 block text-right text-[11px] text-muted-foreground/60">
          {bio.length}/280
        </span>
      </label>

      <label className="mt-1 block">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Pronombres</span>
        <input
          value={pronouns}
          onChange={(event) => setPronouns(event.target.value)}
          maxLength={24}
          placeholder="ej. ella/she"
          className={`${field} sm:max-w-[220px]`}
        />
      </label>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="block text-[12px] text-muted-foreground">Enlaces del perfil</span>
          <span className="text-[11px] text-muted-foreground/60">{links.length}/4</span>
        </div>
        <p className="mb-2 text-[11.5px] text-muted-foreground/70">
          Tu web, tu Instagram, tu canal… aparecen como botones en tu perfil.
        </p>
        <div className="space-y-2">
          {links.map((link, index) => (
            <div key={index} className="flex items-center gap-1.5">
              <input
                value={link.label}
                onChange={(event) => updateLink(index, { label: event.target.value })}
                maxLength={24}
                placeholder="Nombre"
                className={`${field} w-[104px] shrink-0`}
              />
              <div className="relative min-w-0 flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={link.url}
                  onChange={(event) => updateLink(index, { url: event.target.value })}
                  maxLength={200}
                  inputMode="url"
                  placeholder="https://…"
                  className={`${field} pl-8`}
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setLinks((current) => current.filter((_, position) => position !== index))
                }
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-foreground/[0.04] text-muted-foreground transition-colors hover:text-destructive"
                aria-label="Quitar enlace"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
        {links.length < 4 && (
          <button
            type="button"
            onClick={() => setLinks((current) => [...current, { label: "", url: "" }])}
            className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.06] px-2.5 text-[12px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.1] hover:text-foreground"
          >
            <Plus className="size-3.5" /> Añadir enlace
          </button>
        )}
      </div>

      <div className="mt-3">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Color de acento</span>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => setAccent(color)}
              aria-label={`Color ${color}`}
              aria-pressed={accent.toLowerCase() === color}
              className="size-8 rounded-full border-2 transition-transform active:scale-95"
              style={{
                background: color,
                borderColor: accent.toLowerCase() === color ? "#fff" : "transparent",
              }}
            />
          ))}
          <input
            type="color"
            value={accent}
            onChange={(event) => setAccent(event.target.value)}
            aria-label="Color personalizado"
            className="size-8 cursor-pointer rounded-full border border-foreground/15 bg-transparent"
          />
          <input
            value={accent}
            onChange={(event) => setAccent(event.target.value)}
            maxLength={7}
            className="h-8 w-[92px] rounded-[8px] border border-foreground/10 bg-foreground/[0.04] px-2 text-[12.5px] outline-none"
          />
        </div>
      </div>

      <div className="mt-3">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Marco del avatar</span>
        <p className="mb-2 text-[11.5px] text-muted-foreground/70">
          Se desbloquean con invitaciones. Tienes {inviteCount}.
        </p>
        <div className="flex flex-wrap gap-2">
          {FRAMES.map((item) => {
            const unlocked = frames.some((entry) => entry.id === item.id);
            const selected = frame === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setFrame(item.id)}
                aria-pressed={selected}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors",
                  selected
                    ? "border-foreground/30 bg-foreground/[0.1] text-foreground"
                    : "border-foreground/10 bg-foreground/[0.03] text-muted-foreground hover:text-foreground",
                  !unlocked && "cursor-not-allowed opacity-50",
                )}
                title={unlocked ? item.label : `${item.label} · ${item.minInvites} invitaciones`}
              >
                <AvatarFrame frameId={item.id} pad={2} glow={false}>
                  <UserAvatar
                    name={displayName || username || "?"}
                    accent={accent}
                    className="size-[18px] text-[8px]"
                  />
                </AvatarFrame>
                {item.label}
                {!unlocked && <Lock className="size-3" />}
                {selected && <Check className="size-3 text-accent" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="block text-[12px] text-muted-foreground">Etiquetas que se muestran</span>
          <span className="text-[11px] text-muted-foreground/60">{showcase.length}/5</span>
        </div>
        <p className="mb-2 text-[11.5px] text-muted-foreground/70">
          Elige hasta 5 etiquetas propias para llevarlas junto a tu nombre. Si no eliges ninguna, se
          usa OG y tu destacada.
        </p>
        {earned.length ? (
          <div className="flex flex-wrap gap-1.5">
            {earned.map((badge) => {
              const selected = showcase.includes(badge.id);
              return (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => toggleShowcase(badge.id)}
                  aria-pressed={selected}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[10.5px] font-semibold transition-colors",
                    selected
                      ? "border-foreground/30 bg-foreground/[0.12] text-foreground"
                      : "border-foreground/10 bg-foreground/[0.04] text-muted-foreground hover:text-foreground",
                  )}
                >
                  {selected ? (
                    <Check className="size-3" />
                  ) : (
                    <BadgeGlyph badge={badge} className="size-3" />
                  )}
                  {badge.label}
                </button>
              );
            })}
            {showcase.length > 0 && (
              <button
                type="button"
                onClick={() => setShowcase([])}
                className="inline-flex h-7 items-center rounded-full border border-foreground/10 px-2.5 text-[10.5px] text-muted-foreground hover:text-foreground"
              >
                Automática
              </button>
            )}
          </div>
        ) : (
          <p className="rounded-[9px] border border-dashed border-foreground/10 bg-foreground/[0.02] px-3 py-2.5 text-[11.5px] text-muted-foreground">
            Todavía no tienes etiquetas. Abre tu perfil y completa las misiones para ganarlas.
          </p>
        )}

        {earned.length > 0 && (
          <div className="mt-3">
            <span className="mb-1.5 block text-[12px] text-muted-foreground">
              Etiqueta destacada
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFeaturedBadge("")}
                aria-pressed={!featuredBadge}
                className={cn(
                  "inline-flex h-7 items-center rounded-full border px-2.5 text-[10.5px] font-semibold transition-colors",
                  !featuredBadge
                    ? "border-foreground/25 bg-foreground/[0.1] text-foreground"
                    : "border-foreground/10 bg-foreground/[0.04] text-muted-foreground hover:text-foreground",
                )}
              >
                Sin destacada
              </button>
              {earned.map((badge) => (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => setFeaturedBadge(badge.id)}
                  aria-pressed={featuredBadge === badge.id}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[10.5px] font-semibold transition-colors",
                    featuredBadge === badge.id
                      ? "border-foreground/25 bg-foreground/[0.1] text-foreground"
                      : "border-foreground/10 bg-foreground/[0.04] text-muted-foreground hover:text-foreground",
                  )}
                >
                  <BadgeGlyph badge={badge} className="size-3" />
                  {badge.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={save}
        disabled={update.isPending || profile.isLoading}
        className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {update.isPending && <Loader2 className="size-4 animate-spin" />}
        Guardar perfil
      </button>
    </div>
  );
}
