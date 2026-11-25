import { describe, expect, it } from "vitest";
import { fallbackPalette, paletteFromPixels } from "./cover-palette";

describe("cover palette", () => {
  it("builds a stable fallback without an image", () => {
    expect(fallbackPalette("same")).toEqual(fallbackPalette("same"));
    expect(fallbackPalette("one").primary).not.toBe(fallbackPalette("two").primary);
  });

  it("extracts colourful buckets and ignores dark or transparent pixels", () => {
    const pixels = new Uint8ClampedArray([
      230, 40, 55, 255,
      230, 40, 55, 255,
      30, 30, 30, 255,
      250, 250, 250, 255,
      40, 90, 220, 255,
      40, 90, 220, 255,
      0, 0, 0, 0,
    ]);
    const palette = paletteFromPixels(pixels, "cover");
    expect(palette.primary).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    expect(palette.secondary).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    expect(palette.accent).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    expect(palette).not.toEqual(fallbackPalette("cover"));
  });
});
