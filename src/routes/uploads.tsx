import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Music2, Play, Trash2, Upload } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { EmptyState } from "@/components/app/Status";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth/use-auth";
import { pageHead } from "@/lib/head";
import { formatTime } from "@/lib/music/model";
import { player } from "@/lib/player/engine";
import { useDeleteUpload, useUploadMusic, useUploads } from "@/lib/uploads/queries";
import {
  countUploadPlay,
  uploadCoverUrl,
  uploadToTrack,
  type MusicUpload,
} from "@/lib/uploads/api";
import { cn } from "@/lib/utils";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";

export const Route = createFileRoute("/uploads")({
  head: pageHead("Subidas"),
  component: UploadsGated,
});

function UploadsGated() {
  return (
    <SocialAgeGate>
      <Uploads />
    </SocialAgeGate>
  );
}

function Uploads() {
  const { user } = useAuth();
  const uploads = useUploads();
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const remove = useDeleteUpload();
  const list = uploads.data ?? [];

  const play = (upload: MusicUpload, index: number) => {
    const tracks = list.map(uploadToTrack);
    setActiveId(upload.id);
    player().playTracks(tracks, index, "uploads");
    void countUploadPlay(upload);
  };

  return (
    <div className="pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-6 md:px-8 md:pt-9">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
            <Upload className="size-7 md:size-9" /> Subidas
          </h1>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-foreground/45 md:text-[14px]">
            Música de la comunidad: demos, maquetas y canciones que no están en el catálogo. Sube la
            tuya y deja que la escuche todo el mundo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-[11px] bg-headline px-4 text-[13px] font-semibold text-background transition-transform active:scale-[0.97]"
        >
          <Upload className="size-4" /> Subir música
        </button>
      </div>

      {uploads.isLoading ? (
        <p className="mt-7 flex items-center gap-2 px-5 text-[13px] text-foreground/40 md:px-8">
          <Loader2 className="size-4 animate-spin" /> Cargando subidas…
        </p>
      ) : uploads.isError ? (
        <div className="px-5 md:px-8">
          <EmptyState
            icon={<Music2 className="size-5" />}
            title="No se pudieron cargar las subidas"
            text="Aplica la migración pendiente en Supabase y vuelve a intentarlo."
          />
        </div>
      ) : list.length === 0 ? (
        <div className="px-5 md:px-8">
          <EmptyState
            icon={<Music2 className="size-5" />}
            title="Todavía no hay subidas"
            text="Sé la primera persona en publicar una canción aquí. Acepta mp3, m4a, ogg o wav hasta 30 MB."
            action={
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-foreground px-4 text-[13px] font-semibold text-background"
              >
                <Upload className="size-3.5" /> Subir la primera
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 px-5 sm:grid-cols-3 md:px-8 lg:grid-cols-4 xl:grid-cols-5">
          {list.map((upload, index) => {
            const isActive = upload.id === activeId;
            return (
              <div key={upload.id} className="group min-w-0">
                <div className="relative overflow-hidden rounded-[10px]">
                  <Cover
                    src={uploadCoverUrl(upload) || undefined}
                    alt={upload.title}
                    className="aspect-square w-full bg-fill"
                  />
                  <button
                    type="button"
                    onClick={() => play(upload, index)}
                    aria-label={`Reproducir ${upload.title}`}
                    className={cn(
                      "absolute inset-0 flex items-center justify-center bg-black/35 transition-opacity",
                      isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <span className="flex size-11 items-center justify-center rounded-full bg-headline text-background">
                      <Play className="size-4 translate-x-px fill-current" />
                    </span>
                  </button>
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80">
                    {upload.duration_ms ? formatTime(upload.duration_ms) : "—"}
                  </span>
                </div>
                <div className="mt-2 flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-foreground/90">
                      {upload.title}
                    </p>
                    <p className="truncate text-[11.5px] text-foreground/40">
                      {upload.artist || upload.display_name || upload.username || "Marea"}
                      {upload.username ? ` · @${upload.username}` : ""}
                    </p>
                  </div>
                  {user?.id === upload.user_id && (
                    <button
                      type="button"
                      onClick={() => remove.mutate(upload)}
                      aria-label={`Eliminar ${upload.title}`}
                      className="shrink-0 rounded p-1 text-foreground/35 transition-colors hover:text-[#ff8a8a]"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UploadDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function UploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const upload = useUploadMusic();
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [genre, setGenre] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const reset = () => {
    setTitle("");
    setArtist("");
    setGenre("");
    setFile(null);
    setCover(null);
    if (audioInput.current) audioInput.current.value = "";
    if (coverInput.current) coverInput.current.value = "";
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) reset();
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-w-[440px] rounded-[18px] border-border bg-popover/95">
        <DialogTitle>Subir una canción</DialogTitle>
        <DialogDescription>
          Tu archivo se publica en Subidas para que cualquiera pueda escucharlo.
        </DialogDescription>
        <form
          className="mt-1 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!file || !title.trim() || upload.isPending) return;
            upload.mutate(
              { file, cover, title, artist, genre },
              {
                onSuccess: () => {
                  reset();
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <label className="block">
            <span className="text-[12px] font-medium text-foreground/60">Título</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="Nombre de la canción"
              className="mt-1 h-10 w-full rounded-[10px] bg-fill px-3 text-[14px] outline-none focus:bg-fill-hover placeholder:text-muted-foreground/60"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[12px] font-medium text-foreground/60">Artista</span>
              <input
                value={artist}
                onChange={(event) => setArtist(event.target.value)}
                maxLength={120}
                placeholder="Tu nombre"
                className="mt-1 h-10 w-full rounded-[10px] bg-fill px-3 text-[14px] outline-none focus:bg-fill-hover placeholder:text-muted-foreground/60"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-foreground/60">Género</span>
              <input
                value={genre}
                onChange={(event) => setGenre(event.target.value)}
                maxLength={40}
                placeholder="indie, demo…"
                className="mt-1 h-10 w-full rounded-[10px] bg-fill px-3 text-[14px] outline-none focus:bg-fill-hover placeholder:text-muted-foreground/60"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => audioInput.current?.click()}
              className="flex h-10 items-center gap-2 truncate rounded-[10px] bg-fill px-3 text-left text-[12.5px] text-foreground/70 hover:bg-fill-hover"
            >
              <Music2 className="size-4 shrink-0" />
              <span className="truncate">{file ? file.name : "Audio (mp3, wav…)"}</span>
            </button>
            <button
              type="button"
              onClick={() => coverInput.current?.click()}
              className="flex h-10 items-center gap-2 truncate rounded-[10px] bg-fill px-3 text-left text-[12.5px] text-foreground/70 hover:bg-fill-hover"
            >
              <Upload className="size-4 shrink-0" />
              <span className="truncate">{cover ? cover.name : "Portada (opcional)"}</span>
            </button>
          </div>
          <input
            ref={audioInput}
            type="file"
            accept="audio/*,.mp3,.m4a,.ogg,.wav,.flac"
            className="hidden"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <input
            ref={coverInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => setCover(event.target.files?.[0] ?? null)}
          />

          <p className="text-[11px] leading-relaxed text-foreground/35">
            Solo sube música que sea tuya o que tengas permiso para compartir. Máximo 30 MB.
          </p>

          <button
            type="submit"
            disabled={!file || !title.trim() || upload.isPending}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-headline text-[13px] font-semibold text-background transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {upload.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Subiendo…
              </>
            ) : (
              <>
                <Upload className="size-4" /> Publicar
              </>
            )}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
