import { useState } from "react";
import { ListMusic, Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Cover } from "./Cover";
import { useAddToPlaylist, useCreatePlaylist, usePlaylists } from "@/lib/library/queries";
import { mediaUrl } from "@/lib/music/model";
import { setUi, useUi } from "@/lib/ui-state";

export function AddToPlaylistDialog() {
  const track = useUi((s) => s.addToPlaylist);
  const { data: lists, isLoading } = usePlaylists();
  const add = useAddToPlaylist();
  const create = useCreatePlaylist();
  const [title, setTitle] = useState("");
  const close = () => setUi({ addToPlaylist: null });

  return (
    <Dialog
      open={!!track}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-w-[400px] rounded-[20px] border-border bg-popover/90 backdrop-blur-2xl max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[calc(100dvh-16px)] max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-b-none">
        <DialogTitle>Añadir a una lista</DialogTitle>
        <DialogDescription className="truncate">
          {track ? `${track.title} · ${track.artists}` : ""}
        </DialogDescription>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!track || !title.trim()) return;
            const pl = await create.mutateAsync(title.trim());
            add.mutate({ playlistId: pl.id, track, title: pl.title });
            setTitle("");
            close();
          }}
          className="flex gap-2"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nueva lista"
            maxLength={100}
            className="h-11 flex-1 rounded-[10px] bg-fill px-3 text-[14px] outline-none focus:bg-fill-hover md:h-10"
          />
          <button
            type="submit"
            disabled={!title.trim() || create.isPending}
            className="inline-flex h-11 items-center gap-1.5 rounded-[10px] bg-foreground px-3.5 text-[13px] font-semibold text-background disabled:opacity-40 md:h-10 md:px-3"
          >
            {create.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}{" "}
            Crear
          </button>
        </form>
        <div className="-mx-2 max-h-[50vh] overflow-y-auto">
          {isLoading && (
            <p className="px-2 py-4 text-sm text-muted-foreground">Cargando tus listas…</p>
          )}
          {lists?.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => {
                if (track) add.mutate({ playlistId: pl.id, track, title: pl.title });
                close();
              }}
              className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left hover:bg-fill-hover md:py-2"
            >
              {pl.coverUrls?.[0] ? (
                <Cover src={mediaUrl(pl.coverUrls[0])} className="size-11 rounded-[8px]" />
              ) : (
                <div className="flex size-11 items-center justify-center rounded-[8px] bg-fill">
                  <ListMusic className="size-5 text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium">{pl.title}</p>
                <p className="text-[12px] text-muted-foreground">{pl.trackCount ?? 0} canciones</p>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
