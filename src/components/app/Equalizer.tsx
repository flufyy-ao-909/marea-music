import { useRef, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  EQ_BANDS,
  EQ_MAX_CUSTOM_PRESETS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  EQ_PRESETS,
  EQ_PRESET_CATEGORIES,
  EQ_PRESET_NAME_MAX,
  FLAT_EQ,
  clampEqGain,
  findEqCustomPreset,
  findEqPreset,
  formatEqFrequency,
  type EqPresetCategory,
} from "@/lib/player/equalizer";
import { EQ_PRESET_LABELS, EQ_TAB_LABELS } from "@/lib/player/eq-labels";
import { player } from "@/lib/player/engine";
import { getPlayerState, setPlayerState, usePlayer } from "@/lib/player/store";
import { setUi, useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

type Tab = EqPresetCategory | "custom";
const TABS: Tab[] = [...EQ_PRESET_CATEGORIES, "custom"];
const fmt = (db: number) => `${db > 0 ? "+" : ""}${Number.isInteger(db) ? db : db.toFixed(1)}`;
const ratio = (db: number) => (db - EQ_MIN_DB) / (EQ_MAX_DB - EQ_MIN_DB);

function setGains(gains: number[]) {
  if (player().isMobilePlayback() && !getPlayerState().eqMobile) {
    player().activateMobileEqualizer();
  }
  setPlayerState({ eqGains: gains, eqEnabled: true });
  player().applyEq();
}

function Band({
  hz,
  value,
  dimmed,
  onChange,
}: {
  hz: number;
  value: number;
  dimmed: boolean;
  onChange: (db: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const fromY = (y: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || r.height <= 0) return;
    const db = clampEqGain(EQ_MIN_DB + (1 - (y - r.top) / r.height) * (EQ_MAX_DB - EQ_MIN_DB));
    if (db !== value) onChange(db);
  };
  const r = ratio(value);
  const zero = ratio(0);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span
        className={cn(
          "h-3.5 text-[10px] font-semibold tabular-nums",
          Math.abs(value) > 0.01 ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {fmt(value)}
      </span>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label={`${formatEqFrequency(hz)} Hz`}
        aria-orientation="vertical"
        aria-valuemin={EQ_MIN_DB}
        aria-valuemax={EQ_MAX_DB}
        aria-valuenow={value}
        className={cn(
          "relative h-40 w-7 cursor-ns-resize touch-none outline-none sm:h-36 sm:w-8",
          dimmed && "opacity-45",
        )}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) fromY(e.clientY);
        }}
        onDoubleClick={() => onChange(0)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowUp" ? 0.5 : e.key === "ArrowDown" ? -0.5 : 0;
          if (d) {
            e.preventDefault();
            onChange(clampEqGain(value + d));
          }
        }}
      >
        <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-foreground/10" />
        <div
          className="absolute left-1/2 w-1 -translate-x-1/2 rounded-full bg-foreground"
          style={{ bottom: `${Math.min(r, zero) * 100}%`, height: `${Math.abs(r - zero) * 100}%` }}
        />
        <div
          className="absolute left-1/2 size-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-foreground shadow"
          style={{ bottom: `${r * 100}%` }}
        />
      </div>
      <span className="text-[10px] font-medium text-muted-foreground">{formatEqFrequency(hz)}</span>
    </div>
  );
}

export function EqualizerPanel() {
  const { eqEnabled, eqMobile, eqGains, eqCustom, source } = usePlayer((s) => ({
    eqEnabled: s.eqEnabled,
    eqMobile: s.eqMobile,
    eqGains: s.eqGains,
    eqCustom: s.eqCustom,
    source: s.source,
  }));
  const eqAvailable = player().canEqualize();
  const mobile = player().isMobilePlayback();
  const eqOn = eqEnabled && (!mobile || eqMobile);
  const preset = findEqPreset(eqGains);
  const custom = findEqCustomPreset(eqCustom, eqGains);
  const [tab, setTab] = useState<Tab>(preset?.category ?? (custom ? "custom" : "enhance"));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const save = () => {
    const n = name.trim().slice(0, EQ_PRESET_NAME_MAX);
    if (!n) return;
    setPlayerState({
      eqCustom: [
        ...getPlayerState().eqCustom,
        { id: crypto.randomUUID(), name: n, gains: eqGains },
      ],
    });
    setName("");
    setNaming(false);
  };

  const chip =
    "relative flex h-8 items-center justify-center rounded-[8px] px-3 text-[12px] font-semibold transition-colors";
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold">Ecualizador</p>
          <p className="text-[13px] text-muted-foreground">Modela el sonido banda por banda</p>
        </div>
        <Switch
          aria-label="Activar ecualizador"
          checked={eqOn && eqAvailable}
          disabled={!eqAvailable}
          onCheckedChange={(v) => {
            if (v && mobile && !eqMobile) {
              player().activateMobileEqualizer();
              return;
            }
            setPlayerState({ eqEnabled: v });
            player().applyEq();
          }}
        />
      </div>
      {!eqAvailable && (
        <p className="rounded-[10px] bg-fill px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">
          Este navegador no puede procesar el ecualizador. El audio seguirá reproduciéndose sin
          cambios.
        </p>
      )}
      {eqAvailable && mobile && !eqMobile && (
        <div className="rounded-[10px] bg-fill px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">
          <p>
            El audio directo es el que mejor sigue sonando con la pantalla bloqueada. Activa el
            ecualizador para procesar el sonido en este dispositivo; con la pantalla apagada el
            sistema puede suspenderlo.
          </p>
          <button
            type="button"
            onClick={() => player().activateMobileEqualizer()}
            className="mt-2 inline-flex h-8 items-center rounded-[7px] bg-headline px-2.5 text-[12px] font-semibold text-background transition-transform active:scale-[0.97]"
          >
            Activar en este móvil
          </button>
        </div>
      )}
      {eqAvailable && mobile && eqMobile && (
        <div className="rounded-[10px] bg-fill px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">
          <p>
            Ecualizador procesado en este dispositivo. Con la pantalla bloqueada el sistema puede
            suspenderlo: el modo directo es el más estable en segundo plano.
          </p>
          <button
            type="button"
            onClick={() => {
              setPlayerState({ eqEnabled: false, eqMobile: false });
              window.location.reload();
            }}
            className="mt-1 font-semibold text-foreground underline underline-offset-2"
          >
            Volver al modo directo
          </button>
        </div>
      )}
      {source === "youtube" && (
        <p className="rounded-[10px] bg-fill px-3 py-2 text-[12px] text-muted-foreground">
          Esta canción se reproduce desde YouTube y el ecualizador no puede procesarla.
        </p>
      )}
      <div className="no-scrollbar -mx-1 flex justify-between gap-0.5 overflow-x-auto px-1">
        {EQ_BANDS.map((hz, i) => (
          <Band
            key={hz}
            hz={hz}
            value={eqGains[i] ?? 0}
            dimmed={!eqOn}
            onChange={(db) => setGains(eqGains.map((g, j) => (j === i ? db : g)))}
          />
        ))}
      </div>
      <div className="flex gap-1 rounded-[10px] bg-fill p-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "h-8 flex-1 rounded-[7px] text-[12px] font-semibold",
              tab === t
                ? "bg-fill-hover text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {EQ_TAB_LABELS[t]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setGains(FLAT_EQ)}
          className={cn(
            chip,
            eqGains.every((g) => g === 0)
              ? "bg-headline text-background"
              : "bg-fill text-muted-foreground hover:text-foreground",
          )}
        >
          Plano
        </button>
        {tab !== "custom" &&
          EQ_PRESETS.filter((p) => p.category === tab).map((p) => (
            <button
              key={p.id}
              type="button"
              title={EQ_PRESET_LABELS[p.id]?.hint}
              onClick={() => setGains(p.gains)}
              className={cn(
                chip,
                preset?.id === p.id
                  ? "bg-headline text-background"
                  : "bg-fill text-muted-foreground hover:text-foreground",
              )}
            >
              {EQ_PRESET_LABELS[p.id]?.name ?? p.id}
            </button>
          ))}
        {tab === "custom" && (
          <>
            {eqCustom.map((p) => (
              <span
                key={p.id}
                className={cn(
                  chip,
                  "gap-1.5 pr-1.5",
                  custom?.id === p.id
                    ? "bg-headline text-background"
                    : "bg-fill text-muted-foreground",
                )}
              >
                <button type="button" onClick={() => setGains(p.gains)}>
                  {p.name}
                </button>
                <button
                  type="button"
                  aria-label="Eliminar ajuste"
                  onClick={() =>
                    setPlayerState({ eqCustom: eqCustom.filter((c) => c.id !== p.id) })
                  }
                  className="rounded-full p-0.5 hover:bg-foreground/15"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {naming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
                className="flex items-center gap-1"
              >
                <input
                  autoFocus
                  value={name}
                  maxLength={EQ_PRESET_NAME_MAX}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre del ajuste"
                  className="h-8 w-36 rounded-[8px] bg-fill px-2.5 text-[12px] outline-none focus:bg-fill-hover"
                />
                <button type="submit" aria-label="Guardar" className={cn(chip, "bg-fill px-2")}>
                  <Check className="size-4" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={eqCustom.length >= EQ_MAX_CUSTOM_PRESETS}
                onClick={() => setNaming(true)}
                className={cn(
                  chip,
                  "gap-1 bg-fill text-muted-foreground hover:text-foreground disabled:opacity-40",
                )}
              >
                <Plus className="size-3.5" />{" "}
                {eqCustom.length >= EQ_MAX_CUSTOM_PRESETS
                  ? "Límite de ajustes alcanzado"
                  : "Guardar actual"}
              </button>
            )}
            {!eqCustom.length && !naming && (
              <p className="w-full text-[12px] text-muted-foreground">
                Ajusta las bandas y guarda la curva para reutilizarla más tarde
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function EqualizerDialog() {
  const open = useUi((s) => s.equalizerOpen);
  return (
    <Dialog open={open} onOpenChange={(v) => setUi({ equalizerOpen: v })}>
      <DialogContent className="max-w-[440px] rounded-[20px] border-border bg-popover/90 backdrop-blur-2xl max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[calc(100dvh-16px)] max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-b-none">
        <DialogTitle className="sr-only">Ecualizador</DialogTitle>
        <DialogDescription className="sr-only">Ajusta las frecuencias del sonido</DialogDescription>
        <EqualizerPanel />
      </DialogContent>
    </Dialog>
  );
}
