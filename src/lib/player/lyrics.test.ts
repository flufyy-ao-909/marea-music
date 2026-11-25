import { describe, expect, it } from "vitest";
import { activeLine, parseLrc, parseTtml } from "./lyrics";

describe("lyrics", () => {
  it("reads synced LRC lines in time order", () => {
    const lines = parseLrc("[ar:Someone]\n[00:12.50]Hola\n[01:02.00]Adiós");
    expect(lines).toEqual([{ timeMs: 12500, text: "Hola" }, { timeMs: 62000, text: "Adiós" }]);
  });
  it("highlights the line that has started", () => {
    const lines = parseLrc("[00:01.00]a\n[00:05.00]b\n[00:09.00]c");
    expect(activeLine(lines, 6000)).toBe(1);
    expect(activeLine(lines, 500)).toBe(-1);
  });
  it("reads TTML paragraphs with clock times", () => {
    const lines = parseTtml('<p begin="00:01:02.500">Uno <span>dos</span></p><p begin="3.5s">tres</p>');
    expect(lines).toEqual([{ timeMs: 62500, text: "Uno dos" }, { timeMs: 3500, text: "tres" }]);
  });
});
