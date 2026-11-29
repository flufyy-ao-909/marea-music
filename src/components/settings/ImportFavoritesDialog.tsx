import { useState } from "react";
import { Loader2, Music4, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { importFavorites, type FavoritesImportResult } from "@/lib/social/favorites-import";
import { qk } from "@/lib/library/queries";
import { cn } from "@/lib/utils";

type Mode = "link" | "text";

export function ImportFavoritesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [label, setLabel] = useState("");
  const [result, setResult] = useState<FavoritesImportResult | null>(null);

  if (!open) return null;

  const close = () => {
    if (busy) return;
    setResult(null);
    setDone(0);
    setTotal(0);
    onClose();
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    setDone(0);
    setTotal(0);
    try {
      const outcome = await importFavorites(
        mode === "link" ? { url } : { text },
        (step, count, current) => {
          setDone(step);
          setTotal(count);
          setLabel(current);
        },
      );
      setResult(outcome);
      if (outcome.added > 0) {
        void qc.invalidateQueries({ queryKey: qk.library });
        void qc.invalidateQueries({ queryKey: ["social"] });
        toast.success(`${outcome.added} canciones añadidas a Me gusta`);
      } else {
        toast.info("No encontramos canciones nuevas en esa lista.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo importar la lista.");
    } finally {
      setBusy(false);
    }
  };

  const percent = total ? Math.round((done / total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar favoritos"
      onClick={close}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-white/[0.08] bg-[#0c0e0a] p-5 shadow-2xl sm:rounded-[22px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
              Trae tu música
            </p>
            <h2 className="mt-1 flex items-center gap-2 font-display text-[24px] font-bold tracking-[-0.03em]">
              <Sparkles className="size-5 text-accent" /> Importar favoritos
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="inline-flex size-8 items-center justify-center rounded-full bg-white/[0.06] text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
          Pega una playlist pública de Spotify, una lista de YouTube o escribe tus canciones. Las
          buscamos en Marea y las guardamos en Me gusta (hasta 40 por importación).
        </p>

        <div className="mt-4 inline-flex rounded-[10px] bg-white/[0.05] p-1">
          {(
            [
              { id: "link", label: "Enlace" },
              { id: "text", label: "A mano" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              aria-pressed={mode === item.id}
              className={cn(
                "h-8 rounded-[8px] px-3.5 text-[12.5px] font-semibold transition-colors",
                mode === item.id
                  ? "bg-headline text-[#111308]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {mode === "link" ? (
          <div className="mt-3">
            <label className="block">
              <span className="mb-1.5 block text-[12px] text-muted-foreground">
                Enlace de Spotify o YouTube
              </span>
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                inputMode="url"
                placeholder="https://open.spotify.com/playlist/…"
                className="h-11 w-full rounded-[10px] border border-white/10 bg-white/[0.04] px-3 text-[14px] outline-none transition placeholder:text-muted-foreground/50 focus:border-white/25"
              />
            </label>
            <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted-foreground/70">
              <Music4 className="size-3.5" />
              Spotify: playlist, álbum o canción. YouTube: cualquier playlist pública.
            </p>
          </div>
        ) : (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-[12px] text-muted-foreground">
              Una canción por línea
            </span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={7}
              placeholder={"Canción - Artista\nOtra canción - Otro artista"}
              className="w-full resize-none rounded-[10px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] outline-none transition placeholder:text-muted-foreground/50 focus:border-white/25"
            />
          </label>
        )}

        {busy && (
          <div className="mt-4 rounded-[10px] border border-white/[0.07] bg-white/[0.03] p-3">
            <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
              <span className="truncate">{label || "Buscando canciones…"}</span>
              <span className="ml-3 shrink-0 tabular-nums">
                {done}/{total || "?"}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        )}

        {result && (
          <div className="mt-4 rounded-[10px] border border-accent/20 bg-accent/[0.06] p-3 text-[12.5px]">
            <p className="font-semibold text-accent">{result.source}</p>
            <p className="mt-1 text-muted-foreground">
              {result.added} guardadas · {result.missed} sin coincidencia clara de {result.total}.
              {result.missed > 0 && " Puedes buscarlas a mano y darles me gusta."}
            </p>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={close}
            className="h-10 rounded-[9px] px-3.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => void run()}
            disabled={busy || (mode === "link" ? url.trim().length < 10 : text.trim().length < 3)}
            className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            Importar
          </button>
        </div>
      </div>
    </div>
  );
}
