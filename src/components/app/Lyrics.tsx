import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, RefreshCw } from "lucide-react";
import { liner } from "@/lib/liner/endpoints";
import type { Track } from "@/lib/liner/model";
import { player } from "@/lib/player/engine";
import { activeLine, isSynced, parseLyrics, type LyricLine } from "@/lib/player/lyrics";
import { usePlayer } from "@/lib/player/store";
import { cn } from "@/lib/utils";

const SKELETON_WIDTHS = ["82%", "64%", "91%", "58%", "76%", "48%"];

function WordLine({ line, active, positionMs }: { line: LyricLine; active: boolean; positionMs: number }) {
  if (!line.words?.length) {
    return <span>{line.text}</span>;
  }
  return (
    <>
      {line.words.map((word, index) => {
        const sung = active && positionMs >= word.timeMs;
        return (
          <span
            key={index}
            className={cn(
              "transition-colors duration-150",
              word.background && "text-[0.72em] text-muted-foreground/70",
              active && !word.background ? (sung ? "text-foreground" : "text-foreground/30") : "",
            )}
          >
            {word.text}
          </span>
        );
      })}
    </>
  );
}

export function LyricsView({ track }: { track: Track }) {
  const positionMs = usePlayer((s) => s.positionMs);
  const [following, setFollowing] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const resumeTimer = useRef<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["lyrics", track.id],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async () => {
      const artist = track.artistList?.find((a) => a.name)?.name ?? track.artists.split(",")[0]?.trim() ?? "";
      const result = await liner.lyrics(track.title, artist, track.durationMs);
      return parseLyrics(result.candidate.lyrics.format, result.candidate.lyrics.content);
    },
  });

  const lines = useMemo(() => data ?? [], [data]);
  const synced = isSynced(lines);
  const current = activeLine(lines, positionMs);

  useEffect(() => {
    setFollowing(true);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [track.id]);

  useEffect(() => {
    if (!following || current < 0) return;
    const container = scrollRef.current;
    const line = lineRefs.current[current];
    if (!container || !line) return;
    const containerRect = container.getBoundingClientRect();
    const lineRect = line.getBoundingClientRect();
    const target = container.scrollTop + (lineRect.top - containerRect.top) - container.clientHeight * 0.4 + lineRect.height / 2;
    container.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, [current, following, lines.length]);

  useEffect(() => {
    return () => {
      if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    };
  }, []);

  const pauseFollow = () => {
    setFollowing(false);
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setFollowing(true), 6500);
  };

  const resumeFollow = () => {
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    setFollowing(true);
  };

  const seekToLine = (line: LyricLine) => {
    if (line.timeMs === null) return;
    player().seek(line.timeMs);
    resumeFollow();
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 px-1 pb-3">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
          <AudioLines className="size-3.5" /> Letra
        </span>
        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", synced ? "bg-fill text-muted-foreground" : "text-muted-foreground/50")}>
          {synced ? "Sincronizada" : lines.length ? "Sin sincronizar" : ""}
        </span>
      </div>

      <div className="relative min-h-0 flex-1">
        {isLoading ? (
          <div className="space-y-6 px-1 pt-6" aria-label="Buscando la letra">
            {SKELETON_WIDTHS.map((width, index) => (
              <div
                key={index}
                className="h-[1.05em] animate-pulse rounded-full bg-foreground/[0.07] text-[clamp(24px,2.6vw,38px)] leading-[1.15]"
                style={{ width }}
              />
            ))}
          </div>
        ) : isError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-[15px] text-muted-foreground">No se pudo cargar la letra.</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-fill px-3.5 text-[13px] font-medium transition-colors hover:bg-fill-hover"
            >
              <RefreshCw className="size-3.5" /> Reintentar
            </button>
          </div>
        ) : !lines.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-fill text-muted-foreground">
              <AudioLines className="size-5" />
            </span>
            <div>
              <p className="text-[15px] font-medium">Esta canción no tiene letra</p>
              <p className="mt-1 text-[13px] text-muted-foreground">Disfruta de la música.</p>
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onWheel={pauseFollow}
              onTouchMove={pauseFollow}
              className="no-scrollbar h-full overflow-y-auto overscroll-contain px-1 pb-[38%] pt-[24%]"
            >
              <div className="space-y-4 md:space-y-5">
                {lines.map((line, index) => {
                  const active = index === current;
                  const past = current >= 0 && index < current;
                  const background = line.background || line.words?.every((w) => w.background);
                  return (
                    <div
                      key={index}
                      ref={(element) => {
                        lineRefs.current[index] = element;
                      }}
                      role={line.timeMs !== null ? "button" : undefined}
                      tabIndex={line.timeMs !== null ? 0 : undefined}
                      onClick={() => seekToLine(line)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          seekToLine(line);
                        }
                      }}
                      className={cn(
                        "max-w-[42ch] whitespace-pre-wrap text-[clamp(24px,2.6vw,38px)] font-bold leading-[1.16] tracking-[-0.025em] transition-colors duration-300",
                        line.timeMs !== null && "cursor-pointer rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-white/20",
                        background ? "pl-3 text-[clamp(17px,1.8vw,25px)] font-medium text-foreground/35" : "",
                        active
                          ? "text-foreground"
                          : past
                            ? "text-foreground/20 hover:text-foreground/45"
                            : "text-foreground/35 hover:text-foreground/60",
                        active && "drop-shadow-[0_2px_24px_rgba(255,255,255,0.08)]",
                      )}
                    >
                      {line.text === "♪" ? (
                        <span className="inline-flex items-center gap-2 text-[0.55em] font-medium text-foreground/35">
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                        </span>
                      ) : (
                        <WordLine line={line} active={active} positionMs={positionMs} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-background/55 to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background/80 to-transparent" />
            {!following && (
              <button
                type="button"
                onClick={resumeFollow}
                className="liner-glass absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-[12px] font-semibold text-foreground shadow-xl"
              >
                Volver a la letra
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
