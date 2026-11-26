import { useEffect, useMemo, useState } from "react";

export interface CoverPalette {
  primary: string;
  secondary: string;
  accent: string;
}

const cache = new Map<string, CoverPalette>();
const pending = new Map<string, Promise<CoverPalette>>();

function hash(seed: string): number {
  let value = 0;
  for (let index = 0; index < seed.length; index++) {
    value = (value * 31 + seed.charCodeAt(index)) | 0;
  }
  return Math.abs(value);
}

function hsl(hue: number, saturation: number, lightness: number): string {
  return `hsl(${Math.round((hue + 360) % 360)} ${Math.round(saturation)}% ${Math.round(lightness)}%)`;
}

export function fallbackPalette(seed = "marea"): CoverPalette {
  const hue = hash(seed) % 360;
  return {
    primary: hsl(hue, 64, 48),
    secondary: hsl(hue + 52, 56, 35),
    accent: hsl(hue + 196, 60, 46),
  };
}

function hueDistance(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return Math.min(delta, 360 - delta);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness * 100];
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return [hue * 60, saturation * 100, lightness * 100];
}

export function paletteFromPixels(pixels: Uint8ClampedArray, seed = "marea"): CoverPalette {
  const buckets = Array.from({ length: 16 }, () => ({
    weight: 0,
    red: 0,
    green: 0,
    blue: 0,
  }));

  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const alpha = pixels[index + 3] ?? 255;
    if (alpha < 160) continue;
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    const [hue, saturation, lightness] = rgbToHsl(red, green, blue);
    if (lightness < 10 || lightness > 92 || saturation < 16) continue;
    const bucket = buckets[Math.floor(hue / 22.5) % buckets.length];
    if (!bucket) continue;
    const weight = (saturation / 100) * (1 - Math.abs(lightness - 52) / 58);
    bucket.weight += Math.max(0.01, weight);
    bucket.red += red * Math.max(0.01, weight);
    bucket.green += green * Math.max(0.01, weight);
    bucket.blue += blue * Math.max(0.01, weight);
  }

  const ranked = buckets
    .map((bucket, index) => ({ ...bucket, hue: index * 22.5 }))
    .filter((bucket) => bucket.weight > 0.2)
    .sort((a, b) => b.weight - a.weight);
  const picked: Array<{ hue: number; color: string }> = [];
  for (const bucket of ranked) {
    if (picked.some((item) => hueDistance(item.hue, bucket.hue) < 34)) continue;
    const [hue, saturation, lightness] = rgbToHsl(
      bucket.red / bucket.weight,
      bucket.green / bucket.weight,
      bucket.blue / bucket.weight,
    );
    picked.push({
      hue,
      color: hsl(
        hue,
        Math.max(38, Math.min(78, saturation)),
        Math.max(34, Math.min(62, lightness)),
      ),
    });
    if (picked.length === 3) break;
  }

  const fallback = fallbackPalette(seed);
  return {
    primary: picked[0]?.color ?? fallback.primary,
    secondary: picked[1]?.color ?? fallback.secondary,
    accent: picked[2]?.color ?? fallback.accent,
  };
}

function readImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("cover image unavailable"));
    image.src = src;
  });
}

export function getCoverPalette(src: string): Promise<CoverPalette> {
  const key = src.trim();
  if (!key) return Promise.resolve(fallbackPalette());
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  const existing = pending.get(key);
  if (existing) return existing;
  if (typeof document === "undefined") return Promise.resolve(fallbackPalette(key));

  const request = readImage(key)
    .then((image) => {
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 24;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return fallbackPalette(key);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const palette = paletteFromPixels(
        context.getImageData(0, 0, canvas.width, canvas.height).data,
        key,
      );
      cache.set(key, palette);
      return palette;
    })
    .catch(() => fallbackPalette(key))
    .finally(() => pending.delete(key));

  pending.set(key, request);
  return request;
}

export function useCoverPalette(src?: string): CoverPalette {
  const fallback = useMemo(() => fallbackPalette(src || "marea"), [src]);
  const [palette, setPalette] = useState(fallback);

  useEffect(() => {
    setPalette(fallback);
    if (!src) return;
    let active = true;
    void getCoverPalette(src).then((next) => {
      if (active) setPalette(next);
    });
    return () => {
      active = false;
    };
  }, [fallback, src]);

  return palette;
}
