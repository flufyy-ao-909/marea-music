import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const CELLS = 56;
const OUTPUT = 560;

function clampChannel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Turns artwork into the dot-matrix print used across Liner's desktop mixes.
 * The image is sampled on a small grid and redrawn as coloured dots, so bright
 * areas get heavier ink and dark areas fade into the paper.
 */
export function HalftoneCover({
  src,
  alt = "",
  className,
  background = true,
}: {
  src?: string | undefined;
  alt?: string;
  className?: string;
  background?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      if (cancelled) return;
      try {
        const sample = document.createElement("canvas");
        sample.width = CELLS;
        sample.height = CELLS;
        const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
        const out = canvas.getContext("2d");
        if (!sampleCtx || !out) {
          setFailed(true);
          return;
        }

        const scale = Math.max(CELLS / image.width, CELLS / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        sampleCtx.drawImage(
          image,
          (CELLS - width) / 2,
          (CELLS - height) / 2,
          width,
          height,
        );
        const pixels = sampleCtx.getImageData(0, 0, CELLS, CELLS).data;

        canvas.width = OUTPUT;
        canvas.height = OUTPUT;
        out.clearRect(0, 0, OUTPUT, OUTPUT);

        let averageR = 0;
        let averageG = 0;
        let averageB = 0;
        for (let index = 0; index < pixels.length; index += 4) {
          averageR += pixels[index] ?? 0;
          averageG += pixels[index + 1] ?? 0;
          averageB += pixels[index + 2] ?? 0;
        }
        const count = pixels.length / 4;
        averageR /= count;
        averageG /= count;
        averageB /= count;

        if (background) {
          out.fillStyle = `rgb(${clampChannel(averageR * 0.16)}, ${clampChannel(
            averageG * 0.16,
          )}, ${clampChannel(averageB * 0.16)})`;
          out.fillRect(0, 0, OUTPUT, OUTPUT);
        }

        const cell = OUTPUT / CELLS;
        for (let y = 0; y < CELLS; y++) {
          for (let x = 0; x < CELLS; x++) {
            const index = (y * CELLS + x) * 4;
            const r = pixels[index] ?? 0;
            const g = pixels[index + 1] ?? 0;
            const b = pixels[index + 2] ?? 0;
            const alpha = (pixels[index + 3] ?? 255) / 255;
            if (alpha < 0.08) continue;

            const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            const radius = cell * (0.1 + 0.48 * Math.pow(luma, 0.82));
            if (radius < cell * 0.12) continue;

            const lift = luma * 34;
            out.fillStyle = `rgba(${clampChannel(22 + r * 1.16 + lift)}, ${clampChannel(
              22 + g * 1.16 + lift,
            )}, ${clampChannel(22 + b * 1.16 + lift)}, ${0.58 + luma * 0.42})`;
            out.beginPath();
            out.arc(x * cell + cell / 2, y * cell + cell / 2, radius, 0, Math.PI * 2);
            out.fill();
          }
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    image.onerror = () => {
      if (!cancelled) setFailed(true);
    };
    image.src = src;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [src, background]);

  if (failed || !src) {
    return (
      <div
        aria-hidden
        className={cn("relative overflow-hidden bg-[#10120d]", className)}
      >
        {src && (
          <img
            src={src}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-[#080a07]/55" />
        <div className="halftone-fallback absolute inset-0 opacity-80" />
        <div className="absolute inset-0 bg-[radial-gradient(85%_85%_at_30%_15%,rgba(212,234,158,0.18),transparent_68%)]" />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={cn("block size-full", className)}
    />
  );
}
