import {
  Check,
  Feather,
  Film,
  MicVocal,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  TextQuote,
  Type,
  Waves,
  Zap,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useI18n, type MessageKey } from "@/lib/i18n";
import {
  LYRICS_FONT_LABELS,
  LYRICS_FONT_ORDER,
  LYRICS_MODE_ORDER,
  LYRICS_WORD_ORDER,
  setLyricsStyle,
  useLyricsStyle,
  type LyricsFont,
  type LyricsMode,
  type LyricsWordStyle,
} from "@/lib/player/lyrics-style";
import { cn } from "@/lib/utils";

const MODE_ICONS: Record<LyricsMode, typeof Sparkles> = {
  effects: Sparkles,
  karaoke: MicVocal,
  neon: Zap,
  aurora: Sun,
  vapor: Waves,
  cine: Film,
  retro: Terminal,
  default: TextQuote,
  minimal: Feather,
};

const MODE_KEYS: Record<LyricsMode, { name: MessageKey; hint: MessageKey }> = {
  effects: { name: "lyricsStyle.effects.name", hint: "lyricsStyle.effects.hint" },
  karaoke: { name: "lyricsStyle.karaoke.name", hint: "lyricsStyle.karaoke.hint" },
  neon: { name: "lyricsStyle.neon.name", hint: "lyricsStyle.neon.hint" },
  aurora: { name: "lyricsStyle.aurora.name", hint: "lyricsStyle.aurora.hint" },
  vapor: { name: "lyricsStyle.vapor.name", hint: "lyricsStyle.vapor.hint" },
  cine: { name: "lyricsStyle.cine.name", hint: "lyricsStyle.cine.hint" },
  retro: { name: "lyricsStyle.retro.name", hint: "lyricsStyle.retro.hint" },
  default: { name: "lyricsStyle.clean.name", hint: "lyricsStyle.clean.hint" },
  minimal: { name: "lyricsStyle.minimal.name", hint: "lyricsStyle.minimal.hint" },
};

const FONT_HINT_KEYS: Record<LyricsFont, MessageKey> = {
  montserrat: "lyricsStyle.montserrat",
  grotesk: "lyricsStyle.grotesk",
  sora: "lyricsStyle.sora",
  syne: "lyricsStyle.syne",
  unbounded: "lyricsStyle.unbounded",
  serif: "lyricsStyle.serif",
};

const WORD_KEYS: Record<LyricsWordStyle, { name: MessageKey; hint: MessageKey }> = {
  total: { name: "lyricsStyle.total.name", hint: "lyricsStyle.total.hint" },
  fill: { name: "lyricsStyle.fill.name", hint: "lyricsStyle.fill.hint" },
  glow: { name: "lyricsStyle.glow.name", hint: "lyricsStyle.glow.hint" },
  pop: { name: "lyricsStyle.pop.name", hint: "lyricsStyle.pop.hint" },
};

function RangeRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <span className="mb-2 flex items-center justify-between text-[12px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums text-foreground">{display}</span>
      </span>
      <input
        type="range"
        className="marea-range w-full cursor-pointer"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--range-progress": `${progress}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function LyricsStylePanel() {
  const { t } = useI18n();
  const style = useLyricsStyle();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-[14px] font-semibold tracking-[-0.01em]">{t("lyricsStyle.title")}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
          {t("lyricsStyle.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {LYRICS_MODE_ORDER.map((mode) => {
          const Icon = MODE_ICONS[mode];
          const active = style.mode === mode;
          const keys = MODE_KEYS[mode];
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => setLyricsStyle({ mode })}
              className={cn(
                "relative flex min-h-[74px] flex-col items-start gap-1.5 rounded-[13px] border px-2.5 py-2 text-left transition-colors",
                active
                  ? "border-foreground/20 bg-foreground/[0.12] text-foreground"
                  : "border-foreground/[0.06] bg-foreground/[0.035] text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-[8px]",
                  active ? "bg-accent text-accent-foreground" : "bg-foreground/[0.06]",
                )}
              >
                <Icon className="size-3" />
              </span>
              <span className="text-[11.5px] font-semibold leading-none">{t(keys.name)}</span>
              <span className="text-[9.5px] leading-[1.3] text-muted-foreground">
                {t(keys.hint)}
              </span>
              {active && <Check className="absolute right-1.5 top-1.5 size-3 text-accent" />}
            </button>
          );
        })}
      </div>

      <div className="h-px bg-foreground/[0.06]" />

      <div>
        <p className="flex items-center gap-1.5 text-[12px] font-semibold">
          <Type className="size-3.5 text-muted-foreground" /> {t("lyricsStyle.font")}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {LYRICS_FONT_ORDER.map((font) => {
            const meta = LYRICS_FONT_LABELS[font];
            const active = style.font === font;
            return (
              <button
                key={font}
                type="button"
                aria-pressed={active}
                onClick={() => setLyricsStyle({ font })}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-[11px] border px-2.5 py-2 text-left transition-colors",
                  active
                    ? "border-foreground/25 bg-foreground/[0.13]"
                    : "border-foreground/[0.06] bg-foreground/[0.03] hover:bg-foreground/[0.07]",
                )}
              >
                <span
                  className="w-full truncate text-[16px] leading-tight text-foreground"
                  style={{ fontFamily: meta.stack }}
                >
                  {meta.name}
                </span>
                <span className="text-[9.5px] leading-[1.3] text-muted-foreground">
                  {t(FONT_HINT_KEYS[font])}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-[12px] font-semibold">{t("lyricsStyle.wordByWord")}</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {LYRICS_WORD_ORDER.map((wordStyle) => {
            const active = style.wordStyle === wordStyle;
            const keys = WORD_KEYS[wordStyle];
            return (
              <button
                key={wordStyle}
                type="button"
                aria-pressed={active}
                onClick={() => setLyricsStyle({ wordStyle })}
                className={cn(
                  "rounded-[11px] border px-2 py-2 text-left transition-colors",
                  active
                    ? "border-foreground/25 bg-foreground/[0.13] text-foreground"
                    : "border-foreground/[0.06] bg-foreground/[0.03] text-muted-foreground hover:bg-foreground/[0.07]",
                )}
              >
                <span className="block text-[11.5px] font-semibold">{t(keys.name)}</span>
                <span className="mt-0.5 block text-[9.5px] leading-[1.3] text-muted-foreground">
                  {t(keys.hint)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-foreground/[0.06]" />

      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium">{t("lyricsStyle.blur")}</p>
            <p className="text-[11px] text-muted-foreground">{t("lyricsStyle.blurText")}</p>
          </div>
          <Switch
            checked={style.blur}
            onCheckedChange={(blur) => setLyricsStyle({ blur })}
            aria-label={t("lyricsStyle.blur")}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium">{t("lyricsStyle.animated")}</p>
            <p className="text-[11px] text-muted-foreground">{t("lyricsStyle.animatedText")}</p>
          </div>
          <Switch
            checked={style.animatedBackground}
            onCheckedChange={(animatedBackground) => setLyricsStyle({ animatedBackground })}
            aria-label={t("lyricsStyle.animated")}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-[14px] bg-foreground/[0.035] p-3">
        <RangeRow
          label={t("lyricsStyle.size")}
          value={style.fontScale}
          min={0.85}
          max={1.3}
          step={0.05}
          display={`${Math.round(style.fontScale * 100)}%`}
          onChange={(fontScale) => setLyricsStyle({ fontScale })}
        />
        <RangeRow
          label={t("lyricsStyle.offset")}
          value={style.offsetMs}
          min={-2000}
          max={2000}
          step={100}
          display={`${style.offsetMs > 0 ? "+" : ""}${(style.offsetMs / 1000).toFixed(1)} s`}
          onChange={(offsetMs) => setLyricsStyle({ offsetMs })}
        />
      </div>

      <button
        type="button"
        onClick={() =>
          setLyricsStyle({
            mode: "effects",
            font: "montserrat",
            wordStyle: "total",
            blur: true,
            animatedBackground: true,
            fontScale: 1,
            offsetMs: 0,
          })
        }
        className="inline-flex items-center gap-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <RotateCcw className="size-3" /> {t("lyricsStyle.reset")}
      </button>
    </div>
  );
}

// One-tap karaoke: switches to the karaoke lyric scene and back to Marea.
export function KaraokeButton({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  const style = useLyricsStyle();
  const active = style.mode === "karaoke";
  return (
    <button
      type="button"
      aria-label={t("lyricsStyle.karaoke.name")}
      aria-pressed={active}
      title={t("lyricsStyle.karaoke.name")}
      onClick={() => setLyricsStyle({ mode: active ? "effects" : "karaoke" })}
      className={cn(
        "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold transition-all active:scale-95",
        active
          ? "bg-accent px-3 text-accent-foreground shadow-[0_8px_24px_-8px_var(--accent)]"
          : "marea-liquid text-foreground hover:brightness-110",
        compact ? "px-3" : "px-3.5",
        className,
      )}
    >
      <MicVocal className="size-4" />
      {!compact && <span>{t("lyricsStyle.karaoke.name")}</span>}
    </button>
  );
}

export function LyricsStyleButton({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("lyricsStyle.title")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-foreground/10 bg-black/20 text-[12px] font-semibold text-foreground backdrop-blur-xl transition-colors hover:bg-foreground/10",
            compact ? "h-10 px-3" : "h-10 px-3.5",
            className,
          )}
        >
          <SlidersHorizontal className="size-4" />
          {!compact && <span>{t("lyricsStyle.button")}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="max-h-[min(88vh,760px)] w-[min(92vw,352px)] overflow-y-auto rounded-[20px] border-foreground/10 bg-popover/95 p-4 shadow-2xl backdrop-blur-2xl"
      >
        <LyricsStylePanel />
      </PopoverContent>
    </Popover>
  );
}
