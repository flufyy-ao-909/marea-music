import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Play, SearchX, TriangleAlert } from "lucide-react";
import { Cover } from "./Cover";
import { catalog, LinkError, resolveLink } from "@/lib/catalog/catalog";
import { linkOf, providerLabel } from "@/lib/catalog/link-detect";
import { toClientTrack, type Track } from "@/lib/music/model";
import { player } from "@/lib/player/engine";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LinkImport({ url }: { url: string }) {
  const t = useT();
  const parsed = linkOf(url);
  const link = useQuery({
    queryKey: ["catalog", "link", url],
    enabled: Boolean(parsed),
    retry: false,
    staleTime: 10 * 60_000,
    queryFn: () => resolveLink(url),
  });
  const meta = link.data;

  const direct = useQuery({
    queryKey: ["catalog", "track", meta?.trackId ?? ""],
    enabled: Boolean(meta?.trackId),
    staleTime: 30 * 60_000,
    queryFn: () => catalog.track(meta?.trackId ?? ""),
  });
  const matches = useQuery({
    queryKey: ["catalog", "link-search", meta?.query ?? ""],
    enabled: Boolean(meta?.query && !meta.trackId),
    staleTime: 5 * 60_000,
    queryFn: () => catalog.search(meta?.query ?? "", "track"),
  });

  const tracks = useMemo<Track[]>(() => {
    if (direct.data) return [toClientTrack(direct.data)];
    const items = matches.data?.items ?? [];
    return items.flatMap((item) => (item.type === "track" ? [toClientTrack(item)] : []));
  }, [direct.data, matches.data]);

  const list = tracks.slice(0, 5);
  const loading = link.isLoading || direct.isLoading || matches.isLoading;
  const failed = link.isError;
  const unsupported = failed && link.error instanceof LinkError && link.error.status === 422;
  const provider = parsed ? providerLabel(parsed.provider, meta?.host ?? parsed.id) : "";

  const play = (track: Track) => player().playTracks([track], 0, "link");

  return (
    <div className="mx-5 mt-5 overflow-hidden rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.03] md:mx-8">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/45">
        <span>{t("link.title")}</span>
        {provider && (
          <span className="rounded-full bg-headline/15 px-2 py-0.5 tracking-[0.08em] text-headline">
            {provider}
          </span>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 px-4 py-4 text-[13px] text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t("link.resolving")}
        </div>
      )}

      {!loading && failed && (
        <div className="flex items-start gap-3 px-4 py-4">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium">
              {unsupported ? t("link.notSupported") : t("link.readError")}
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{t("link.hint")}</p>
          </div>
        </div>
      )}

      {!loading && meta && !failed && (
        <div className="px-4 pb-4 pt-3">
          <div className="flex items-center gap-3">
            <Cover
              src={meta.coverUrl ?? list[0]?.coverUrl}
              alt={meta.title || list[0]?.title || ""}
              className="size-12 rounded-[7px]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-foreground/90">
                {meta.title || list[0]?.title}
              </p>
              <p className="truncate text-[11.5px] text-foreground/45">
                {meta.artist ?? list[0]?.artists ?? ""}
              </p>
            </div>
            {list[0] && (
              <button
                type="button"
                onClick={() => play(list[0]!)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] bg-headline px-3 text-[12.5px] font-semibold text-background transition-transform active:scale-[0.97]"
              >
                <Play className="size-3.5 fill-current" />
                <span className="hidden sm:inline">{t("link.playHere")}</span>
              </button>
            )}
          </div>

          {!list.length && (
            <div className="mt-3 flex items-start gap-2.5 rounded-[10px] bg-foreground/[0.03] px-3 py-2.5">
              <SearchX className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-[13px] font-medium">{t("link.notFound")}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{t("link.notFoundText")}</p>
              </div>
            </div>
          )}

          {list.length > 1 && (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
                {t("link.alternatives")}
              </p>
              <ul className="mt-1.5">
                {list.slice(1).map((track) => (
                  <li key={track.id}>
                    <button
                      type="button"
                      onClick={() => play(track)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-[9px] px-1.5 py-1.5 text-left transition-colors",
                        "hover:bg-foreground/[0.05]",
                      )}
                    >
                      <Cover
                        src={track.coverUrl}
                        alt={track.title}
                        className="size-8 rounded-[5px]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] text-foreground/85">
                          {track.title}
                        </span>
                        <span className="block truncate text-[11px] text-foreground/40">
                          {track.artists}
                        </span>
                      </span>
                      <Play className="size-3.5 shrink-0 fill-current text-foreground/35" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
