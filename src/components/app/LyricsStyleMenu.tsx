import {
  Check,
  Feather,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  TextQuote,
  Zap,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  LYRICS_MODE_LABELS,
  LYRICS_MODE_ORDER,
  setLyricsStyle,
  useLyricsStyle,
  type LyricsMode,
} from "@/lib/player/lyrics-style";
import { cn } from "@/lib/utils";

const MODE_ICONS: Record<LyricsMode, typeof Sparkles> = {
  effects: Sparkles,
  neon: Zap,
  aurora: Sun,
  retro: Terminal,
  default: TextQuote,
  minimal: Feather,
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
  const style = useLyricsStyle();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-[14px] font-semibold tracking-[-0.01em]">Estilo de la letra</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
          Elige la escena: desde limpia hasta neón, aurora o retro.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {LYRICS_MODE_ORDER.map((mode) => {
          const Icon = MODE_ICONS[mode];
          const active = style.mode === mode;
          const meta = LYRICS_MODE_LABELS[mode];
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => setLyricsStyle({ mode })}
              className={cn(
                "relative flex min-h-[88px] flex-col items-start gap-2 rounded-[14px] border px-2.5 py-2.5 text-left transition-colors",
                active
                  ? "border-white/20 bg-white/[0.12] text-foreground"
                  : "border-white/[0.06] bg-white/[0.035] text-muted-foreground hover:bg-white/[0.07] hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-[9px]",
                  active ? "bg-accent text-accent-foreground" : "bg-white/[0.06]",
                )}
              >
                <Icon className="size-3.5" />
              </span>
              <span className="text-[12px] font-semibold leading-none">{meta.name}</span>
              <span className="text-[10px] leading-[1.35] text-muted-foreground">{meta.hint}</span>
              {active && <Check className="absolute right-2 top-2 size-3.5 text-accent" />}
            </button>
          );
        })}
      </div>

      <div className="h-px bg-white/[0.06]" />

      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium">Desenfoque de letra</p>
            <p className="text-[11px] text-muted-foreground">
              Suaviza el cambio entre líneas y palabras.
            </p>
          </div>
          <Switch
            checked={style.blur}
            onCheckedChange={(blur) => setLyricsStyle({ blur })}
            aria-label="Desenfoque de letra"
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium">Fondo animado</p>
            <p className="text-[11px] text-muted-foreground">
              La portada y su paleta se mueven contigo.
            </p>
          </div>
          <Switch
            checked={style.animatedBackground}
            onCheckedChange={(animatedBackground) => setLyricsStyle({ animatedBackground })}
            aria-label="Fondo animado"
          />
        </div>
      </div>

      <div className="space-y-4 rounded-[14px] bg-white/[0.035] p-3">
        <RangeRow
          label="Tamaño"
          value={style.fontScale}
          min={0.85}
          max={1.3}
          step={0.05}
          display={`${Math.round(style.fontScale * 100)}%`}
          onChange={(fontScale) => setLyricsStyle({ fontScale })}
        />
        <RangeRow
          label="Desfase"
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
            blur: true,
            animatedBackground: true,
            fontScale: 1,
            offsetMs: 0,
          })
        }
        className="inline-flex items-center gap-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <RotateCcw className="size-3" /> Restablecer estilo
      </button>
    </div>
  );
}

export function LyricsStyleButton({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Estilo de la letra"
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 text-[12px] font-semibold text-foreground backdrop-blur-xl transition-colors hover:bg-white/10",
            compact ? "h-10 px-3" : "h-10 px-3.5",
            className,
          )}
        >
          <SlidersHorizontal className="size-4" />
          {!compact && <span>Estilo</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(92vw,340px)] rounded-[20px] border-white/10 bg-popover/95 p-4 shadow-2xl backdrop-blur-2xl"
      >
        <LyricsStylePanel />
      </PopoverContent>
    </Popover>
  );
}
