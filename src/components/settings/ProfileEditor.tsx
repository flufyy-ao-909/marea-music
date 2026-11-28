import { useEffect, useRef, useState } from "react";
import { ImagePlus, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { uploadProfileImage } from "@/lib/social/feed";
import { useMyProfile, useUpdateProfile } from "@/lib/social/feed-queries";
import { orderedBadges, type BadgeId } from "@/lib/social/badges";
import { BadgeGlyph, UserBadges } from "@/components/social/UserBadges";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-[9px] border border-white/10 bg-white/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-white/25";

const ACCENTS = ["#c9dd93", "#8fb7ff", "#f0a6c8", "#f5c26b", "#9de6d0", "#c9a7ff"];

export function ProfileEditor() {
  const profile = useMyProfile();
  const update = useUpdateProfile();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [status, setStatus] = useState("");
  const [accent, setAccent] = useState("#c9dd93");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [pronouns, setPronouns] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [featuredBadge, setFeaturedBadge] = useState<BadgeId | "">("");
  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);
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
    setLinkUrl(data.link_url ?? "");
    setFeaturedBadge((data.featured_badge as BadgeId | null) ?? "");
  }, [profile.data]);

  const data = profile.data;
  const earned = orderedBadges(data?.badges);

  const save = () => {
    const cleanLink = linkUrl.trim();
    if (cleanLink && !/^https?:\/\/[^\s]+$/i.test(cleanLink)) {
      toast.error("El enlace debe empezar por http:// o https://.");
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
      link_url: cleanLink || null,
      featured_badge: featuredBadge || null,
    });
  };

  const pick = async (file: File | undefined, kind: "avatar" | "banner") => {
    if (!file) return;
    setUploading(kind);
    try {
      const url = await uploadProfileImage(file, kind);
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
    }
  };

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => avatarInput.current?.click()}
          className="group relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[0.05]"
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
        <input
          ref={avatarInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => void pick(event.target.files?.[0], "avatar")}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">Avatar y portada</p>
          <p className="text-[11.5px] text-muted-foreground">
            Sube una imagen (máx. 5 MB) o pega un enlace.
          </p>
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-white/[0.07] px-2.5 text-[12px] font-medium"
            >
              Avatar
            </button>
            <button
              type="button"
              onClick={() => bannerInput.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-white/[0.07] px-2.5 text-[12px] font-medium"
            >
              {uploading === "banner" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ImagePlus className="size-3.5" />
              )}
              Portada
            </button>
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

      {bannerUrl && (
        <div className="mt-3 h-20 w-full overflow-hidden rounded-[10px] border border-white/10">
          <img src={bannerUrl} alt="" className="size-full object-cover" />
        </div>
      )}

      {data && (
        <div className="mt-3">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Así se verá</span>
          <div className="overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#0b0d0a]">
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
                <div className="shrink-0 rounded-full p-[2px]" style={{ background: accent }}>
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      className="size-12 rounded-full border-2 border-[#0b0d0a] object-cover"
                    />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-full border-2 border-[#0b0d0a] bg-[#141610] text-[15px] font-bold text-white/80">
                      {(displayName || username || "?").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 pb-0.5">
                  <p className="truncate text-[13px] font-semibold">
                    {displayName || username || "Tu nombre"}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="truncate text-[10.5px] text-muted-foreground">
                      @{username || "usuario"}
                      {pronouns ? ` · ${pronouns}` : ""}
                    </span>
                    <UserBadges
                      profile={{ ...data, featured_badge: featuredBadge || null }}
                      limit={3}
                      showRank
                    />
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
      </label>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Bio</span>
        <textarea
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={280}
          rows={3}
          placeholder="Cuenta algo de ti o de tu música"
          className="w-full resize-none rounded-[9px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-white/25"
        />
        <span className="mt-1 block text-right text-[11px] text-muted-foreground/60">
          {bio.length}/280
        </span>
      </label>

      <div className="mt-1 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Pronombres</span>
          <input
            value={pronouns}
            onChange={(event) => setPronouns(event.target.value)}
            maxLength={24}
            placeholder="ej. ella/she"
            className={field}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Enlace</span>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              maxLength={200}
              placeholder="https://tuweb.com"
              className={`${field} pl-8`}
            />
          </div>
        </label>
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
            className="size-8 cursor-pointer rounded-full border border-white/15 bg-transparent"
          />
          <input
            value={accent}
            onChange={(event) => setAccent(event.target.value)}
            maxLength={7}
            className="h-8 w-[92px] rounded-[8px] border border-white/10 bg-white/[0.04] px-2 text-[12.5px] outline-none"
          />
        </div>
      </div>

      <div className="mt-3">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">Etiqueta destacada</span>
        <p className="mb-2 text-[11.5px] text-muted-foreground/70">
          Aparece justo después de OG, junto a tu nombre.
        </p>
        {earned.length ? (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFeaturedBadge("")}
              aria-pressed={!featuredBadge}
              className={cn(
                "inline-flex h-7 items-center rounded-full border px-2.5 text-[10.5px] font-semibold transition-colors",
                !featuredBadge
                  ? "border-white/25 bg-white/[0.1] text-white"
                  : "border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground",
              )}
            >
              Automática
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
                    ? "border-white/25 bg-white/[0.1] text-white"
                    : "border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground",
                )}
              >
                <BadgeGlyph badge={badge} className="size-3" />
                {badge.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-[9px] border border-dashed border-white/10 bg-white/[0.02] px-3 py-2.5 text-[11.5px] text-muted-foreground">
            Todavía no tienes etiquetas. Abre tu perfil y completa las misiones para ganarlas.
          </p>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">URL del avatar</span>
          <input
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://…"
            className={field}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">URL de la portada</span>
          <input
            value={bannerUrl}
            onChange={(event) => setBannerUrl(event.target.value)}
            placeholder="https://…"
            className={field}
          />
        </label>
      </div>

      <button
        type="button"
        onClick={save}
        disabled={update.isPending || profile.isLoading}
        className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {update.isPending && <Loader2 className="size-4 animate-spin" />}
        Guardar perfil
      </button>
    </div>
  );
}
