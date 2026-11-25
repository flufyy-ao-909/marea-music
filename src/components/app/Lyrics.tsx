import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, RefreshCw } from "lucide-react";
import { liner } from "@/lib/liner/endpoints";
import type { Track } from "@/lib/liner/model";
import { player } from "@/lib/player/engine";
import { activeLine, isSynced, parseLyrics, type LyricLine } from "@/lib/player/lyrics";
import { useLyricsStyle, type LyricsMode } from "@/lib/player/lyrics-style";
import { usePlayer } from "@/lib/player/store";
import { cn } from "@/lib/utils";
import { LyricsStyleButton } from "./LyricsStyleMenu";

const SKELETON_WIDTHS = ["82%", "64%", "91%", "58%", "76%", "48%"];

function WordLine({
  line,
  active,
  positionMs,
  mode,
}: {
  line: LyricLine;
  active: boolean;
  positionMs: number;
  mode: LyricsMode;
}) {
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
            data-word-sung={sung ? "true" : "false"}
            className={cn(
              "lyrics-word transition-colors duration-150",
              word.background && "text-[0.72em] text-muted-foreground/70",
              active && !word.background
                ? sung
                  ? "lyrics-word-sung"
                  : "lyrics-word-unsung"
                : "",
              mode === "minimal" && active && !sung && "text-foreground/35",
            )}
          >
            {word.text}
          </span>
        );
      })}
    </>
  );
}

function lyricsAttempts(track: Track): Array<{ title: string; artist: string; durationMs: number | undefined }> {
  const artists =
    track.artistList?.map((artist) => artist.name.trim()).filter(Boolean) ??
    track.artists
      .split(",")
      .map((artist) => artist.trim())
      .filter(Boolean);
  const primary = artists[0] ?? "";
  const cleanTitle = track.title
    .replace(/\s*[\(\[][^)\]]*[\)\]]/g, "")
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit|version).*$/i, "")
    .trim();
  const attempts = [
    { title: track.title, artist: primary, durationMs: track.durationMs },
    { title: track.title, artist: artists.join(", "), durationMs: undefined },
    { title: cleanTitle || track.title, artist: primary, durationMs: undefined },
    { title: cleanTitle || track.title, artist: "", durationMs: undefined },
  ];
  // A provider may index a remix or edit under the parent title; this last pass
  // is intentionally cheap because it runs only after all other combinations.
  const baseTitle = track.title.split(/\s+[-–—]\s+/)[0]?.trim();
  if (baseTitle && baseTitle !== cleanTitle) {
    attempts.push({ title: baseTitle, artist: primary, durationMs: undefined });
  }
  const seen = new Set<string>();
  return attempts.filter((attempt) => {
    const key = `${attempt.title.toLowerCase()}|${attempt.artist.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function fetchLyrics(track: Track): Promise<LyricLine[]> {
  for (const attempt of lyricsAttempts(track)) {
    try {
      const result = await liner.lyrics(attempt.title, attempt.artist, attempt.durationMs);
      const candidate = result.candidate;
      const content = candidate?.lyrics?.content;
      if (!candidate || !content?.trim()) continue;
      const parsed = parseLyrics(candidate.lyrics.format, content);
      if (parsed.some((line) => line.text.trim())) return parsed;
    } catch {
      // Try the next metadata combination: providers index different title forms.
    }
  }
  return [];
}

export function LyricsView({ track, immersive = false }: { track: Track; immersive?: boolean }) {
  const positionMs = usePlayer((s) => s.positionMs);
  const style = useLyricsStyle();
  const [following, setFollowing] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const resumeTimer = useRef<number | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["lyrics", track.id, track.title, track.artists, track.durationMs],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: () => fetchLyrics(track),
  });

  const lines = useMemo(() => data ?? [], [data]);
  const synced = isSynced(lines);
  const current = activeLine(lines, positionMs - style.offsetMs);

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
    const target =
      container.scrollTop +
      (lineRect.top - containerRect.top) -
      container.clientHeight * (immersive ? 0.44 : 0.4) +
      lineRect.height / 2;
    container.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, [current, following, lines.length, immersive]);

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

  const rootStyle = { "--lyric-scale": style.fontScale } as CSSProperties;

  return (
    <div
      className={cn(
        "lyrics-stage relative flex h-full min-h-0 flex-col",
        `lyrics-mode-${style.mode}`,
      )}
      style={rootStyle}
      data-mode={style.mode}
    >
      {style.mode === "effects" && style.animatedBackground && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="lyrics-aurora absolute left-1/2 top-1/2 size-[min(90vw,620px)] -translate-x-1/2 -translate-y-1/2 animate-float-b opacity-70" />
          <div className="ambient-orb ambient-orb-a opacity-30 animate-float-a" />
          <div className="ambient-orb ambient-orb-b opacity-25 animate-float-b" />
        </div>
      )}

      {!immersive && (
        <div className="relative flex shrink-0 items-center justify-between gap-3 px-1 pb-3">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
            <AudioLines className="size-3.5" /> Letra
          </span>
          <span className="flex items-center gap-2">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-medium",
                synced ? "bg-fill text-muted-foreground" : "text-muted-foreground/50",
              )}
            >
              {synced ? "Sincronizada" : lines.length ? "Sin sincronizar" : ""}
            </span>
            <LyricsStyleButton compact />
          </span>
        </div>
      )}

      {immersive && (
        <div className="pointer-events-none relative flex shrink-0 items-center justify-center pb-1 pt-1">
          <span className="rounded-full border border-white/[0.06] bg-black/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-white/40 backdrop-blur-sm">
            {synced ? "Letra sincronizada" : lines.length ? "Letra sin sincronizar" : "Letra"}
          </span>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {isLoading ? (
          <div
            className={cn(
              "space-y-6 px-1 pt-8",
              immersive && "mx-auto w-full max-w-[min(92vw,980px)] pt-[18vh]",
            )}
            aria-label="Buscando la letra"
          >
            {SKELETON_WIDTHS.map((width, index) => (
              <div
                key={index}
                className="h-[1.05em] animate-pulse rounded-full bg-foreground/[0.07]"
                style={{ width, fontSize: "calc(clamp(26px, 3.4vw, 48px) * var(--lyric-scale))" }}
              />
            ))}
          </div>
        ) : !lines.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.035] text-muted-foreground">
              <AudioLines className="size-5" />
            </span>
            <div>
              <p className="text-[16px] font-semibold">No encontramos esta letra</p>
              <p className="mt-1 max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground">
                Probamos varias versiones del título y del artista. Puedes reintentar por si el proveedor tarda en responder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold transition-colors hover:bg-white/[0.1]"
            >
              <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} /> Buscar de nuevo
            </button>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onWheel={pauseFollow}
              onTouchMove={pauseFollow}
              aria-label="Letra de la canción"
              className={cn(
                "no-scrollbar h-full overflow-y-auto overscroll-contain px-1",
                style.blur && "lyrics-mask",
                immersive
                  ? "pb-[42%] pt-[24%] md:pb-[36%] md:pt-[22%]"
                  : "pb-[38%] pt-[24%]",
              )}
            >
              <div
                className={cn(
                  "space-y-4 md:space-y-5",
                  immersive && "mx-auto w-full max-w-[min(92vw,980px)] space-y-5 md:space-y-6",
                )}
              >
                {lines.map((line, index) => {
                  const active = index === current;
                  const past = current >= 0 && index < current;
                  const background = line.background || line.words?.every((word) => word.background);
                  const distance = current >= 0 ? Math.abs(index - current) : 99;
                  const blur =
                    style.blur && current >= 0 && !active
                      ? Math.min(1.1, Math.max(0, distance - 1) * 0.34)
                      : 0;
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
                      style={{ filter: blur > 0 ? `blur(${blur}px)` : undefined }}
                      className={cn(
                        "lyrics-line max-w-[42ch] whitespace-pre-wrap transition-[color,opacity,filter] duration-300",
                        immersive && "max-w-[min(92vw,980px)]",
                        line.timeMs !== null &&
                          "cursor-pointer rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-white/20",
                        background
                          ? "pl-3 font-medium text-foreground/35"
                          : "",
                        active
                          ? "is-active text-foreground"
                          : past
                            ? "text-foreground/20 hover:text-foreground/45"
                            : "text-foreground/35 hover:text-foreground/60",
                      )}
                      data-active={active ? "true" : "false"}
                      data-background={background ? "true" : "false"}
                    >
                      {line.text === "♪" ? (
                        <span className="inline-flex items-center gap-2 text-[0.55em] font-medium text-foreground/35">
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                          <span className="inline-block size-1.5 rounded-full bg-current" />
                        </span>
                      ) : (
                        <WordLine
                          line={line}
                          active={active}
                          positionMs={positionMs - style.offsetMs}
                          mode={style.mode}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b to-transparent",
                style.mode === "minimal" ? "from-background/45" : "from-background/55",
              )}
            />
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t to-transparent",
                style.mode === "minimal" ? "from-background/65" : "from-background/80",
              )}
            />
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
