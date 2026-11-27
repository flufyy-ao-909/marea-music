import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useMyProfile, useUpdateProfile } from "@/lib/social/feed-queries";

const field =
  "h-10 w-full rounded-[9px] border border-white/10 bg-white/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/60 focus:border-white/25";

export function ProfileEditor() {
  const profile = useMyProfile();
  const update = useUpdateProfile();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [accent, setAccent] = useState("#c9dd93");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");

  useEffect(() => {
    const data = profile.data;
    if (!data) return;
    setDisplayName(data.display_name ?? "");
    setUsername(data.username ?? "");
    setBio(data.bio ?? "");
    setAccent(data.accent || "#c9dd93");
    setAvatarUrl(data.avatar_url ?? "");
    setBannerUrl(data.banner_url ?? "");
  }, [profile.data]);

  const save = () => {
    update.mutate({
      display_name: displayName,
      username,
      bio,
      accent,
      avatar_url: avatarUrl,
      banner_url: bannerUrl,
    });
  };

  return (
    <div className="px-4 py-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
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

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">Color de acento</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={accent}
              onChange={(event) => setAccent(event.target.value)}
              aria-label="Color de acento"
              className="size-10 shrink-0 cursor-pointer rounded-[8px] border border-white/10 bg-transparent"
            />
            <input
              value={accent}
              onChange={(event) => setAccent(event.target.value)}
              maxLength={7}
              className={field}
            />
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] text-muted-foreground">URL del avatar</span>
          <input
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://…"
            className={field}
          />
        </label>
      </div>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[12px] text-muted-foreground">
          URL de la portada del perfil
        </span>
        <input
          value={bannerUrl}
          onChange={(event) => setBannerUrl(event.target.value)}
          placeholder="https://…"
          className={field}
        />
      </label>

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
