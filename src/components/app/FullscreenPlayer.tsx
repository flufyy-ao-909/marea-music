import { useEffect, useRef } from "react";
import { ChevronDown, ListMusic, MicVocal, SlidersHorizontal, X } from "lucide-react";
import { Cover } from "./Cover";
import { ArtistLinks } from "./ArtistLinks";
import { BackgroundBadge } from "./BackgroundBadge";
import { LikeButton } from "./LikeButton";
import { DislikeButton } from "./DislikeButton";
import { TrackMenu } from "./TrackMenu";
import { LyricsView } from "./Lyrics";
import { LyricsStyleButton } from "./LyricsStyleMenu";
import { AmbientStage } from "./Backdrop";
import {
  PlayPauseButton,
  RepeatButton,
  ShuffleButton,
  SkipButton,
  Timeline,
  VolumeControl,
} from "./PlayerControls";
import { player } from "@/lib/player/engine";
import { currentTrack, setPlayerState, usePlayer } from "@/lib/player/store";
import { useLyricsStyle } from "@/lib/player/lyrics-style";
import { largeCover, type Track } from "@/lib/music/model";
import { setUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

function Queue() {
  const t = useT();
  const { queue, index: currentIndex } = usePlayer((s) => ({ queue: s.queue, index: s.index }));
  const upcoming = queue.slice(currentIndex + 1);
  const now = queue[currentIndex];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-2 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
        <ListMusic className="size-3.5" /> {t("common.queue")}
      </div>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-6">
        {now && (
          <>
            <p className="px-2 pb-2 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("player.nowPlaying")}
            </p>
            <QueueRow track={now} active onClick={() => player().toggle()} />
          </>
        )}
        <p className="px-2 pb-2 pt-5 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t("player.upNext")}
        </p>
        {!upcoming.length && (
          <p className="px-2 text-[14px] leading-relaxed text-muted-foreground">
            {t("player.queueEmpty")}
          </p>
        )}
        {upcoming.map((track, index) => (
          <QueueRow
            key={`${track.id}-${index}`}
            track={track}
            onClick={() => player().jumpTo(currentIndex + 1 + index)}
            onRemove={() => player().removeFromQueue(currentIndex + 1 + index)}
          />
        ))}
      </div>
    </div>
  );
}

function QueueRow({
  track,
  active,
  onClick,
  onRemove,
}: {
  track: Track;
  active?: boolean;
  onClick: () => void;
  onRemove?: () => void;
}) {
  const t = useT();
  return (
    <div className="group flex items-center gap-1 rounded-[12px] pr-1 transition-colors hover:bg-fill-hover">
      <button
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 py-2 text-left outline-none focus-visible:bg-fill-hover"
      >
        <Cover src={track.coverUrl} className="size-11 rounded-[8px]" />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[14px] font-medium", active && "text-accent")}>
            {track.title}
          </span>
          <span className="block truncate text-[13px] text-muted-foreground">{track.artists}</span>
          <span className="mt-1 block">
            <BackgroundBadge track={track} />
          </span>
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={t("player.removeFromQueue")}
          onClick={onRemove}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 max-md:opacity-100"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

function sourceLabel(source: string | null, t: ReturnType<typeof useT>) {
  if (source === "stream") return t("player.sourceStream");
  if (source === "youtube") return t("player.sourceYoutube");
  return t("common.loading");
}

function ControlsDock({
  track,
  panel,
  error,
  onToggle,
}: {
  track: Track;
  panel: "queue" | "lyrics" | null;
  error: string | null;
  onToggle: (next: "queue" | "lyrics") => void;
}) {
  const t = useT();
  return (
    <div
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 14px)" }}
      className="relative z-10 mx-auto w-full max-w-[780px] shrink-0 px-3 pt-2 md:px-6 md:pb-6"
    >
      <div className="rounded-[24px] border border-white/[0.09] bg-[#090a08]/92 px-3.5 py-3 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.95)] backdrop-blur-2xl md:rounded-[28px] md:px-5 md:py-4">
        {panel === "queue" && (
          <div className="mb-3 flex items-center gap-3 md:hidden">
            <Cover src={track.coverUrl} className="size-10 rounded-[8px]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{track.title}</p>
              <p className="truncate text-[12px] text-muted-foreground">{track.artists}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <LikeButton track={track} className="size-9" size="size-4" />
              <DislikeButton track={track} className="size-9" size="size-4" />
            </div>
          </div>
        )}
        {error && <p className="mb-2 text-[13px] text-destructive">{error}</p>}
        <Timeline big />
        <div className="mt-3 flex items-center justify-between">
          <ShuffleButton className="size-10" />
          <div className="flex items-center gap-3.5">
            <SkipButton dir="prev" className="size-12" iconClass="size-6" />
            <PlayPauseButton
              className="size-[64px] shadow-[0_12px_34px_-12px_rgba(0,0,0,0.9)] md:size-[70px]"
              iconClass="size-8"
            />
            <SkipButton dir="next" className="size-12" iconClass="size-6" />
          </div>
          <RepeatButton className="size-10" />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <VolumeControl className="max-md:hidden" />
          <div className="flex flex-1 items-center justify-around gap-1 md:flex-none md:justify-end md:gap-2">
            <button
              type="button"
              aria-label={t("common.lyrics")}
              aria-pressed={panel === "lyrics"}
              onClick={() => onToggle("lyrics")}
              className={cn(
                "flex size-10 items-center justify-center rounded-full transition-all active:scale-90",
                panel === "lyrics"
                  ? "bg-accent text-accent-foreground shadow-[0_8px_24px_-8px_var(--accent)]"
                  : "text-muted-foreground hover:bg-white/10 hover:text-foreground",
              )}
            >
              <MicVocal className="size-[19px]" />
            </button>
            <button
              type="button"
              aria-label={t("common.equalizer")}
              onClick={() => setUi({ equalizerOpen: true })}
              className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-white/10 hover:text-foreground active:scale-90"
            >
              <SlidersHorizontal className="size-[19px]" />
            </button>
            <button
              type="button"
              aria-label={t("common.queue")}
              aria-pressed={panel === "queue"}
              onClick={() => onToggle("queue")}
              className={cn(
                "flex size-10 items-center justify-center rounded-full transition-all active:scale-90",
                panel === "queue"
                  ? "bg-white/15 text-foreground"
                  : "text-muted-foreground hover:bg-white/10 hover:text-foreground",
              )}
            >
              <ListMusic className="size-[19px]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function LyricsNowPlaying({ track, error }: { track: Track; error: string | null }) {
  const big = largeCover(track.coverUrl);
  return (
    <div className="mx-auto flex w-full max-w-[340px] flex-col">
      <Cover
        src={big}
        priority
        sizes="(min-width: 1024px) 30vw, 320px"
        className="aspect-square w-full max-w-[min(100%,40vh)] rounded-[16px] shadow-[0_30px_90px_-25px_rgba(0,0,0,0.9)]"
      />
      <div className="mt-5 flex w-full items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[23px] font-bold tracking-[-0.02em]">{track.title}</h2>
          <ArtistLinks
            track={track}
            className="mt-0.5 block truncate text-[14px] text-muted-foreground"
          />
          <div className="mt-2">
            <BackgroundBadge track={track} />
          </div>
        </div>
        <LikeButton
          track={track}
          className="size-10 shrink-0 border border-white/10 bg-black/20 backdrop-blur-xl"
          size="size-[18px]"
        />
      </div>
      {error && <p className="mt-3 text-[12px] leading-relaxed text-destructive">{error}</p>}
      <Timeline big className="mt-5" />
      <div className="mt-4 flex items-center justify-between">
        <ShuffleButton className="size-9" />
        <div className="flex items-center gap-3">
          <SkipButton dir="prev" className="size-11" iconClass="size-5" />
          <PlayPauseButton
            className="size-[56px] shadow-[0_14px_38px_-14px_rgba(0,0,0,0.9)]"
            iconClass="size-6"
          />
          <SkipButton dir="next" className="size-11" iconClass="size-5" />
        </div>
        <RepeatButton className="size-9" />
      </div>
      <div className="mt-4 flex justify-center">
        <VolumeControl className="w-[180px] justify-center" />
      </div>
    </div>
  );
}

export function FullscreenPlayer() {
  const t = useT();
  const open = usePlayer((s) => s.fullscreen);
  const panel = usePlayer((s) => s.panel);
  const source = usePlayer((s) => s.source);
  const error = usePlayer((s) => s.error);
  const track = usePlayer((s) => currentTrack(s));
  const { animatedBackground } = useLyricsStyle();
  const touchStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlayerState({ fullscreen: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open]);

  if (!open || !track) return null;
  const big = largeCover(track.coverUrl);
  const toggle = (next: "queue" | "lyrics") =>
    setPlayerState({ panel: panel === next ? null : next });
  const lyricsStage = panel === "lyrics";

  const onTouchStart = (event: React.TouchEvent) => {
    touchStart.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (start === null) return;
    const end = event.changedTouches[0]?.clientY ?? start;
    if (end - start > 80) setPlayerState({ fullscreen: false });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("player.player")}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background animate-in fade-in duration-300"
    >
      <AmbientStage src={big || undefined} animated={animatedBackground} variant="stage" />

      <header
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ paddingTop: "max(env(safe-area-inset-top), 12px)" }}
        className="relative z-10 flex shrink-0 items-start justify-between gap-2 px-4 md:px-8 md:pt-5"
      >
        <button
          ref={closeRef}
          type="button"
          aria-label={t("player.close")}
          onClick={() => setPlayerState({ fullscreen: false })}
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/20 backdrop-blur-xl transition-colors hover:bg-white/10"
        >
          <ChevronDown className="size-5" />
        </button>
        <div className="pointer-events-none min-w-0 flex-1 text-center">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {lyricsStage ? "Marea" : sourceLabel(source, t)}
          </p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground/55">
            {lyricsStage ? track.title : "Marea"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {lyricsStage && <LyricsStyleButton compact />}
          {lyricsStage && (
            <button
              type="button"
              aria-label={t("common.queue")}
              onClick={() => toggle("queue")}
              className="hidden size-10 items-center justify-center rounded-full border border-white/10 bg-black/20 text-muted-foreground backdrop-blur-xl transition-colors hover:bg-white/10 hover:text-foreground lg:flex"
            >
              <ListMusic className="size-[18px]" />
            </button>
          )}
          <TrackMenu
            track={track}
            className="size-10 border border-white/10 bg-black/20 backdrop-blur-xl"
          />
        </div>
      </header>

      {lyricsStage ? (
        <>
          <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pt-1 md:px-10 lg:grid lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-10 lg:px-12 lg:py-3">
            <div className="hidden min-h-0 flex-col items-center justify-center lg:flex">
              <LyricsNowPlaying track={track} error={error} />
            </div>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <LyricsView track={track} immersive />
            </div>
          </div>
          <div className="lg:hidden">
            <ControlsDock track={track} panel={panel} error={error} onToggle={toggle} />
          </div>
        </>
      ) : (
        <>
          <div
            className={cn(
              "relative z-10 mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 pb-2 pt-4 md:grid md:gap-10 md:px-10",
              panel ? "md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]" : "md:place-items-center",
            )}
          >
            <div
              className={cn(
                "flex min-h-0 flex-col items-center justify-center",
                panel && "max-md:hidden",
              )}
            >
              <Cover
                src={big}
                priority
                sizes="(max-width: 768px) 70vw, 390px"
                className="aspect-square w-full max-w-[min(70vw,34vh)] rounded-[18px] shadow-[0_30px_90px_-25px_rgba(0,0,0,0.85)] md:max-w-[min(390px,42vh)]"
              />
              <div className="mt-5 flex w-full max-w-[390px] items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[20px] font-bold tracking-[-0.02em] md:text-[23px]">
                    {track.title}
                  </h2>
                  <ArtistLinks
                    track={track}
                    className="mt-0.5 block truncate text-[14px] text-muted-foreground md:text-[15px]"
                  />
                  <div className="mt-2">
                    <BackgroundBadge track={track} />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <LikeButton
                    track={track}
                    className="size-10 border border-white/10 bg-black/20 backdrop-blur-xl"
                    size="size-[18px]"
                  />
                  <DislikeButton
                    track={track}
                    className="size-10 border border-white/10 bg-black/20 backdrop-blur-xl"
                    size="size-[18px]"
                  />
                </div>
              </div>
            </div>

            {panel === "queue" && (
              <div className="min-h-0 flex-1 md:py-2">
                <Queue />
              </div>
            )}
          </div>
          <ControlsDock track={track} panel={panel} error={error} onToggle={toggle} />
        </>
      )}
    </div>
  );
}
