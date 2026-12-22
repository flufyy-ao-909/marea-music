import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, Languages, RefreshCw } from "lucide-react";
import { lyricsLookup, lyricsTranslate } from "@/lib/lyrics/lyrics.functions";
import { UI_LOCALE_TARGET, translateLyricsLines } from "@/lib/lyrics/translate";
import { useI18n } from "@/lib/i18n";
import type { Track } from "@/lib/music/model";
import { player } from "@/lib/player/engine";
import {
  activeLine,
  isSynced,
  parseLyrics,
  type LyricLine,
  type LyricWord,
} from "@/lib/player/lyrics";
import { useLyricsStyle } from "@/lib/player/lyrics-style";
import {
  betterLyrics,
  LYRICS_PROVIDER_LABELS,
  makeLyricsResult,
  type LyricsResult,
} from "@/lib/lyrics/chain";
import { useCoverPalette } from "@/lib/cover-palette";
import { usePlayer } from "@/lib/player/store";
import { cn } from "@/lib/utils";
import { LyricsStyleButton } from "./LyricsStyleMenu";

const SKELETON_WIDTHS = ["82%", "64%", "91%", "58%", "76%", "48%"];

// Providers that only timestamp words roughly still need a fallback length, and
// a word never lasts longer than the next one starts.
const WORD_FALLBACK_MS = 600;
const WORD_MIN_MS = 120;

function wordProgress(word: LyricWord, next: LyricWord | undefined, positionMs: number): number {
  const start = word.timeMs;
  const declared = word.endMs > start ? word.endMs : start + WORD_FALLBACK_MS;
  const end = Math.max(
    start + WORD_MIN_MS,
    next && next.timeMs > start ? Math.min(declared, next.timeMs) : declared,
  );
  if (positionMs <= start) return 0;
  if (positionMs >= end) return 1;
  return (positionMs - start) / (end - start);
}

function WordLine({
  line,
  active,
  offsetMs,
}: {
  line: LyricLine;
  active: boolean;
  offsetMs: number;
}) {
  // Only the active line follows the playhead: the rest return a constant
  // snapshot, so a position tick does not re-render the whole sheet.
  const positionMs = usePlayer((s) => (active && line.words?.length ? s.positionMs - offsetMs : 0));
  const words = line.words;
  if (!words?.length) {
    return <span>{line.text}</span>;
  }

  // Words are sorted in time, so the current one is the last that already began.
  let current = -1;
  if (active) {
    for (let index = 0; index < words.length; index++) {
      const time = words[index]?.timeMs;
      if (time === undefined) continue;
      if (time <= positionMs) current = index;
      else break;
    }
  }

  return (
    <>
      {words.map((word, index) => {
        const progress =
          active && !word.background ? wordProgress(word, words[index + 1], positionMs) : 0;
        const sung = progress > 0;
        // The trailing space stays outside the span: inside, it would take the
        // last slice of the gradient and the colour would die on blank space.
        const trailing = /\s$/.test(word.text);
        const text = trailing ? word.text.replace(/\s+$/, "") : word.text;
        return (
          <Fragment key={index}>
            <span
              data-word-sung={sung ? "true" : "false"}
              data-word-current={active && index === current ? "true" : "false"}
              style={
                active
                  ? ({ "--word-fill": `${(progress * 100).toFixed(1)}%` } as CSSProperties)
                  : undefined
              }
              className={cn(
                "lyrics-word",
                word.background && "text-[0.72em] text-muted-foreground/70",
                active && !word.background
                  ? sung
                    ? "lyrics-word-sung"
                    : "lyrics-word-unsung"
                  : "",
              )}
            >
              {text}
            </span>
            {trailing ? " " : null}
          </Fragment>
        );
      })}
    </>
  );
}

// One row per line. Only the active row receives the playhead, so a position
// tick repaints a single line instead of the whole lyric sheet.
const LyricRow = memo(function LyricRow({
  line,
  index,
  active,
  offsetMs,
  translation,
  immersive,
  background,
  onSeek,
  registerRef,
}: {
  line: LyricLine;
  index: number;
  active: boolean;
  offsetMs: number;
  translation?: string | undefined;
  immersive: boolean;
  background: boolean;
  onSeek: (line: LyricLine) => void;
  registerRef: (index: number, element: HTMLDivElement | null) => void;
}) {
  const setRef = useCallback(
    (element: HTMLDivElement | null) => {
      registerRef(index, element);
    },
    [index, registerRef],
  );
  const seek = useCallback(() => {
    onSeek(line);
  }, [line, onSeek]);
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSeek(line);
      }
    },
    [line, onSeek],
  );

  return (
    <div
      ref={setRef}
      role={line.timeMs !== null ? "button" : undefined}
      tabIndex={line.timeMs !== null ? 0 : undefined}
      onClick={seek}
      onKeyDown={onKeyDown}
      className={cn(
        "lyrics-line max-w-[40ch] whitespace-pre-wrap",
        immersive && "max-w-[720px]",
        line.timeMs !== null &&
          "cursor-pointer rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-white/20",
        background && "pl-3 font-medium",
        active ? "is-active text-foreground" : "hover:opacity-60",
      )}
      data-active={active ? "true" : "false"}
      data-background={background ? "true" : "false"}
    >
      {line.text === "♪" ? (
        <span className="lyrics-dots inline-flex items-center gap-2 text-[0.55em] font-medium text-foreground/45">
          <span className="inline-block size-1.5 rounded-full bg-current" />
          <span className="inline-block size-1.5 rounded-full bg-current" />
          <span className="inline-block size-1.5 rounded-full bg-current" />
        </span>
      ) : (
        <>
          <WordLine line={line} active={active} offsetMs={offsetMs} />
          {translation?.trim() ? (
            <span className="lyrics-translation mt-1 block text-[0.6em] font-normal leading-snug tracking-normal text-muted-foreground">
              {translation}
            </span>
          ) : null}
        </>
      )}
    </div>
  );
});

function lyricsAttempts(
  track: Track,
): Array<{ title: string; artist: string; album: string; durationMs: number | undefined }> {
  const artists =
    track.artistList?.map((artist) => artist.name.trim()).filter(Boolean) ??
    track.artists
      .split(",")
      .map((artist) => artist.trim())
      .filter(Boolean);
  const primary = artists[0] ?? "";
  const cleanTitle = track.title
    .replace(/\s*[([][^)\]]*[)\]]/g, "")
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit|version).*$/i, "")
    .trim();
  const album = track.album?.title ?? "";
  const attempts = [
    { title: track.title, artist: primary, album, durationMs: track.durationMs },
    { title: track.title, artist: artists.join(", "), album: "", durationMs: undefined },
    { title: cleanTitle || track.title, artist: primary, album: "", durationMs: undefined },
    { title: cleanTitle || track.title, artist: "", album: "", durationMs: undefined },
  ];
  // A provider may index a remix or edit under the parent title; this last pass
  // is intentionally cheap because it runs only after all other combinations.
  const baseTitle = track.title.split(/\s+[-–—]\s+/)[0]?.trim();
  if (baseTitle && baseTitle !== cleanTitle) {
    attempts.push({ title: baseTitle, artist: primary, album: "", durationMs: undefined });
  }
  const seen = new Set<string>();
  return attempts.filter((attempt) => {
    const key = `${attempt.title.toLowerCase()}|${attempt.artist.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// A word-synced sheet whose timings fit the track scores 100 or more; anything
// below means the match is doubtful (a stub, a longer edit, a live take) and is
// worth another metadata variant.
const CONFIDENT_SCORE = 100;

async function fetchLyrics(track: Track): Promise<LyricsResult | null> {
  let best: LyricsResult | null = null;
  // Metadata variants are tried in order, but never more than a handful: every
  // attempt asks two providers at once and providers rate-limit per client.
  for (const attempt of lyricsAttempts(track).slice(0, 4)) {
    try {
      const result = await lyricsLookup({
        data: {
          title: attempt.title,
          artist: attempt.artist,
          album: attempt.album,
          ...(attempt.durationMs ? { durationMs: attempt.durationMs } : {}),
        },
      });
      if (!result.ok || !result.content?.trim() || !result.format) continue;
      const lines = parseLyrics(result.format, result.content);
      if (!lines.some((line) => line.text.trim())) continue;
      const candidate = makeLyricsResult(
        lines,
        result.provider ?? "lrclib",
        result.sync ?? (isSynced(lines) ? "line" : "plain"),
        track.durationMs,
      );
      // Word timings that fit the track are the ceiling: no later title variant
      // can beat them, so stop asking the providers.
      if (candidate.score >= CONFIDENT_SCORE) return candidate;
      best = betterLyrics(best, candidate);
    } catch {
      // Try the next metadata combination: providers index different title forms.
    }
  }
  return best;
}

export function LyricsView({ track, immersive = false }: { track: Track; immersive?: boolean }) {
  const { locale, t } = useI18n();
  const style = useLyricsStyle();
  const palette = useCoverPalette(track.coverUrl);
  const [following, setFollowing] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const resumeTimer = useRef<number | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["lyrics", track.id, track.title, track.artists, track.durationMs],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: () => fetchLyrics(track),
  });

  const lines = useMemo(() => data?.lines ?? [], [data]);
  const synced = isSynced(lines);
  const provider = data ? LYRICS_PROVIDER_LABELS[data.provider] : "";
  const sourceLabel = !lines.length
    ? ""
    : synced
      ? `${provider} · ${data?.sync === "word" ? t("lyrics.wordByWord") : t("lyrics.byLine")}`
      : t("lyrics.unsynced");
  // Selecting only the active line index keeps the sheet still on every position
  // tick; the active row subscribes to the clock on its own.
  const current = usePlayer((s) => activeLine(lines, s.positionMs - style.offsetMs));

  const target = UI_LOCALE_TARGET[locale] ?? "es";
  const translation = useQuery({
    queryKey: [
      "lyrics-translation",
      track.id,
      target,
      lines.length,
      lines[0]?.text ?? "",
      lines[lines.length - 1]?.text ?? "",
    ],
    enabled: showTranslation && lines.length > 0,
    staleTime: 24 * 60 * 60_000,
    retry: 1,
    queryFn: async () => {
      const payload = {
        target,
        lines: lines.slice(0, 250).map((line) => line.text.slice(0, 500)),
      };
      // The translation endpoint allows cross-origin calls, so the device asks
      // first: its connection is never rate-limited like the Worker address.
      try {
        if (typeof window !== "undefined") {
          const direct = await translateLyricsLines(payload.lines, target);
          if (direct) return direct;
        }
      } catch {
        // Cross-origin call blocked: ask the server instead.
      }
      try {
        const result = await lyricsTranslate({ data: payload });
        if (result.ok && result.lines) return result.lines;
      } catch {
        // Server path also failed; the view shows the translation error.
      }
      throw new Error("translation failed");
    },
  });
  const translatedLines = showTranslation ? translation.data : undefined;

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
      container.clientHeight * (immersive ? 0.48 : 0.4) +
      lineRect.height / 2;
    container.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, [current, following, lines.length, immersive]);

  useEffect(() => {
    return () => {
      if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    };
  }, []);

  const pauseFollow = useCallback(() => {
    setFollowing(false);
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setFollowing(true), 6500);
  }, []);

  const resumeFollow = useCallback(() => {
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    setFollowing(true);
  }, []);

  const seekToLine = useCallback(
    (line: LyricLine) => {
      if (line.timeMs === null) return;
      player().seek(line.timeMs);
      resumeFollow();
    },
    [resumeFollow],
  );

  const registerRef = useCallback((index: number, element: HTMLDivElement | null) => {
    lineRefs.current[index] = element;
  }, []);

  const translateLabel = showTranslation ? t("lyrics.original") : t("lyrics.translate");
  const translateButton = (
    <button
      type="button"
      aria-pressed={showTranslation}
      disabled={!lines.length}
      onClick={() => setShowTranslation((value) => !value)}
      title={translation.isError ? t("lyrics.translationError") : undefined}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-black/20 px-3 text-[12px] font-semibold backdrop-blur-xl transition-colors hover:bg-white/10 disabled:opacity-40",
        showTranslation && "border-white/25 bg-white/[0.12] text-foreground",
      )}
    >
      <Languages className={cn("size-3.5", translation.isFetching && "animate-pulse")} />
      {translation.isFetching ? t("lyrics.translating") : translateLabel}
    </button>
  );

  const rootStyle = useMemo(
    () =>
      ({
        "--lyric-scale": style.fontScale,
        "--ambient-a": palette.primary,
        "--ambient-b": palette.secondary,
        "--ambient-c": palette.accent,
        "--lyric-enter-blur": style.blur
          ? style.mode === "effects" || style.mode === "neon"
            ? "12px"
            : style.mode === "default" || style.mode === "aurora"
              ? "8px"
              : "0px"
          : "0px",
      }) as CSSProperties,
    [palette.accent, palette.primary, palette.secondary, style.blur, style.fontScale, style.mode],
  );

  return (
    <div
      className={cn(
        "lyrics-stage relative flex h-full min-h-0 flex-col",
        `lyrics-mode-${style.mode}`,
      )}
      style={rootStyle}
      data-mode={style.mode}
      data-font={style.font}
      data-word={style.wordStyle}
      data-blur={style.blur ? "true" : "false"}
    >
      {!immersive && (
        <div className="relative flex shrink-0 items-center justify-between gap-3 px-1 pb-3">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
            <AudioLines className="size-3.5" /> {t("common.lyrics")}
          </span>
          <span className="flex items-center gap-2">
            <span
              title={synced ? t("lyrics.byProvider", { provider }) : undefined}
              className={cn(
                "max-w-[15ch] truncate rounded-full px-2 py-0.5 text-[10px] font-medium",
                synced ? "bg-fill text-muted-foreground" : "text-muted-foreground/50",
              )}
            >
              {sourceLabel}
            </span>
            {translateButton}
            <LyricsStyleButton compact />
          </span>
        </div>
      )}

      <div className={cn("relative min-h-0 flex-1", immersive && "pt-2")}>
        {immersive && <div className="absolute right-1 top-0 z-20">{translateButton}</div>}
        {showTranslation && translation.isError && !translation.isFetching && (
          <p
            role="status"
            className="absolute left-1/2 top-12 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-destructive/30 bg-black/65 px-3 py-1 text-[11px] text-destructive backdrop-blur-xl"
          >
            {t("lyrics.translationError")}
          </p>
        )}
        {isLoading ? (
          <div
            className={cn(
              "space-y-6 px-1 pt-8",
              immersive && "mx-auto w-full max-w-[720px] pt-[18vh]",
            )}
            aria-label={t("lyrics.searching")}
          >
            {SKELETON_WIDTHS.map((width, index) => (
              <div
                key={index}
                className="h-[1.05em] animate-pulse rounded-full bg-foreground/[0.07]"
                style={{
                  width,
                  fontFamily: "var(--font-lyrics)",
                  fontSize: "calc(clamp(26px, 2.5vw, 34px) * var(--lyric-scale))",
                }}
              />
            ))}
          </div>
        ) : !lines.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.035] text-muted-foreground">
              <AudioLines className="size-5" />
            </span>
            <div>
              <p className="text-[16px] font-semibold">{t("lyrics.notFound")}</p>
              <p className="mt-1 max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground">
                {t("lyrics.notFoundText")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold transition-colors hover:bg-white/[0.1]"
            >
              <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
              {t("lyrics.searchAgain")}
            </button>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onWheel={pauseFollow}
              onTouchMove={pauseFollow}
              aria-label={t("lyrics.label")}
              className={cn(
                "no-scrollbar lyrics-mask h-full overflow-y-auto overscroll-contain px-1",
                immersive ? "pb-[42%] pt-[30%] md:pb-[38%] md:pt-[26%]" : "pb-[38%] pt-[24%]",
              )}
            >
              <div
                className={cn(
                  "space-y-5 md:space-y-6",
                  immersive && "mx-auto w-full max-w-[720px] space-y-5 md:space-y-7",
                )}
              >
                {lines.map((line, index) => (
                  <LyricRow
                    key={index}
                    line={line}
                    index={index}
                    active={index === current}
                    offsetMs={style.offsetMs}
                    translation={translatedLines?.[index]}
                    immersive={immersive}
                    background={
                      line.background === true || line.words?.every((w) => w.background) === true
                    }
                    onSeek={seekToLine}
                    registerRef={registerRef}
                  />
                ))}
              </div>
            </div>
            {!following && (
              <button
                type="button"
                onClick={resumeFollow}
                className="marea-glass absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-[12px] font-semibold text-foreground shadow-xl"
              >
                {t("lyrics.follow")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
