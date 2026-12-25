import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CloudUpload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { uploadDeviceLibrary } from "@/lib/library/cloud";
import { qk } from "@/lib/library/queries";

export function LibraryUploadRow() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await uploadDeviceLibrary();
      const total = result.likes + result.albums + result.artists + result.playlists;
      if (!total) {
        toast.info("Tu biblioteca ya está en la nube. No quedaba nada en este dispositivo.");
      } else {
        toast.success(
          `Subido: ${result.likes} canciones, ${result.albums} álbumes, ${result.artists} artistas y ${result.playlists} listas.`,
        );
      }
      void qc.invalidateQueries({ queryKey: qk.library });
      void qc.invalidateQueries({ queryKey: ["social"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir la biblioteca.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void upload()}
      disabled={busy}
      className="flex w-full items-center justify-between gap-4 rounded-[15px] px-4 py-3.5 text-left transition-colors hover:bg-foreground/[0.045] disabled:opacity-60"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-foreground/[0.06]">
          <CloudUpload className="size-4 text-muted-foreground" />
        </span>
        <span>
          <span className="block text-[14px] font-medium">Biblioteca en la nube</span>
          <span className="block text-[12px] text-muted-foreground">
            Sube las canciones, álbumes, artistas y listas guardadas en este dispositivo.
          </span>
        </span>
      </span>
      {busy ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <CloudUpload className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  );
}
