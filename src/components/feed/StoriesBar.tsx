import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { useAuth } from "@/lib/auth/use-auth";
import { cn } from "@/lib/utils";
import { useDeleteStory, usePublishStory, useStories } from "@/lib/social/story-queries";
import type { Story } from "@/lib/social/stories";
import { UserBadges } from "@/components/social/UserBadges";

function initials(name: string) {
  return (name || "?").slice(0, 1).toUpperCase();
}

export function StoriesBar() {
  const { user } = useAuth();
  const stories = useStories();
  const publish = usePublishStory();
  const remove = useDeleteStory();
  const [open, setOpen] = useState<Story | null>(null);
  const [composing, setComposing] = useState(false);
  const [caption, setCaption] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  return (
    <div className="mt-5">
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 md:px-8">
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="flex w-[68px] shrink-0 flex-col items-center gap-1.5"
        >
          <span className="flex size-[58px] items-center justify-center rounded-full border border-dashed border-white/20 bg-white/[0.04] text-muted-foreground">
            <Plus className="size-5" />
          </span>
          <span className="truncate text-[10.5px] text-muted-foreground">Tu historia</span>
        </button>

        {stories.data?.map((story) => {
          const mine = story.user_id === user?.id;
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => setOpen(story)}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className="rounded-full p-[2px]"
                style={{
                  background: `linear-gradient(140deg, ${story.accent || "#c9dd93"}, #70864a)`,
                }}
              >
                {story.avatar_url ? (
                  <Cover
                    src={story.avatar_url}
                    alt=""
                    round
                    className="size-[54px] border-2 border-[#080908]"
                  />
                ) : (
                  <span className="flex size-[54px] items-center justify-center rounded-full border-2 border-[#080908] bg-[#141610] text-[16px] font-bold text-white/85">
                    {initials(story.display_name || story.username)}
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-[10.5px] text-muted-foreground">
                {mine ? "Tú" : story.username}
              </span>
            </button>
          );
        })}

        {!stories.isLoading && !stories.data?.length && (
          <p className="self-center text-[12px] text-muted-foreground/70">
            Nadie ha publicado historias todavía.
          </p>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(null)}
        >
          <div
            className="relative w-full max-w-sm overflow-hidden rounded-[20px] border border-white/10 bg-[#101210]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold">
                  {open.display_name || open.username}
                </p>
                <p className="text-[11px] text-muted-foreground">@{open.username} · 24 h</p>
                <UserBadges profile={open} limit={2} className="mt-1" />
              </div>
              <div className="flex items-center gap-1">
                {open.user_id === user?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      remove.mutate(open.id);
                      setOpen(null);
                    }}
                    aria-label="Borrar historia"
                    className="inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-white/10 hover:text-foreground"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(null)}
                  aria-label="Cerrar"
                  className="inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-white/10 hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            {open.image_url && (
              <img src={open.image_url} alt="" className="max-h-[60vh] w-full object-cover" />
            )}
            <div className="px-4 py-4">
              {open.caption && (
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{open.caption}</p>
              )}
              {open.track && (
                <div className="mt-3 flex items-center gap-3 rounded-[12px] border border-white/10 bg-white/[0.04] p-2.5">
                  {open.track.coverUrl ? (
                    <Cover src={open.track.coverUrl} alt="" className="size-10 rounded-[7px]" />
                  ) : null}
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{open.track.title}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {open.track.artists}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {composing && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setComposing(false)}
        >
          <form
            className="w-full max-w-sm rounded-[20px] border border-white/10 bg-[#101210] p-4"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              if (!caption.trim() && !imageUrl.trim()) return;
              publish.mutate(
                { caption, imageUrl: imageUrl || null },
                {
                  onSuccess: () => {
                    setCaption("");
                    setImageUrl("");
                    setComposing(false);
                  },
                },
              );
            }}
          >
            <p className="text-[15px] font-semibold">Nueva historia</p>
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={200}
              rows={3}
              placeholder="¿Qué estás escuchando ahora?"
              className="mt-3 w-full resize-none rounded-[10px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] outline-none placeholder:text-muted-foreground/60"
            />
            <input
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="Enlace a una imagen (opcional)"
              className="mt-2 h-10 w-full rounded-[10px] border border-white/10 bg-white/[0.04] px-3 text-[13.5px] outline-none placeholder:text-muted-foreground/60"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposing(false)}
                className="h-9 rounded-[9px] px-3 text-[13px] text-muted-foreground hover:text-foreground"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={publish.isPending || (!caption.trim() && !imageUrl.trim())}
                className={cn(
                  "h-9 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-[#111308] disabled:opacity-40",
                )}
              >
                Publicar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
