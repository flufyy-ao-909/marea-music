import { describe, expect, it } from "vitest";
import { activeLine, parseLrc, parseLyrics, parseTtml } from "./lyrics";

describe("lyrics", () => {
  it("reads synced LRC lines in time order", () => {
    const lines = parseLrc("[ar:Someone]\n[00:12.50]Hola\n[01:02.00]Adiós");
    expect(lines).toEqual([
      { timeMs: 12500, text: "Hola" },
      { timeMs: 62000, text: "Adiós" },
    ]);
  });
  it("reads enhanced LRC word timings", () => {
    const [line] = parseLrc("[00:12.00]<00:12.00>Hello <00:12.60>world");
    expect(line?.text).toBe("Hello world");
    expect(line?.words?.map((word) => ({ timeMs: word.timeMs, text: word.text.trim() }))).toEqual([
      { timeMs: 12000, text: "Hello" },
      { timeMs: 12600, text: "world" },
    ]);
  });
  it("highlights the line that has started", () => {
    const lines = parseLrc("[00:01.00]a\n[00:05.00]b\n[00:09.00]c");
    expect(activeLine(lines, 6000)).toBe(1);
    expect(activeLine(lines, 500)).toBe(-1);
  });
  it("reads TTML paragraphs with clock times and word timings", () => {
    const [line, second] = parseTtml(
      '<p begin="00:01:02.500" end="00:01:05.000"><span begin="00:01:02.500" end="00:01:03.000">Uno</span> <span begin="00:01:03.000" end="00:01:05.000">dos</span></p><p begin="3.5s">tres</p>',
    );
    expect(line?.timeMs).toBe(62500);
    expect(line?.endMs).toBe(65000);
    expect(line?.text).toBe("Uno dos");
    expect(line?.words?.map((word) => ({ timeMs: word.timeMs, text: word.text.trim() }))).toEqual([
      { timeMs: 62500, text: "Uno" },
      { timeMs: 63000, text: "dos" },
    ]);
    expect(second).toMatchObject({ timeMs: 3500, text: "tres" });
    expect(second?.words).toHaveLength(1);
  });
  it("reads richsync words with offsets", () => {
    const lines = parseLyrics(
      "richsync",
      JSON.stringify([
        {
          ts: 1,
          te: 3,
          l: [
            { c: "Hola", o: 0 },
            { c: " ", o: 0.4 },
            { c: "mundo", o: 0.4 },
          ],
        },
      ]),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).toBe("Hola mundo");
    expect(
      lines[0]?.words?.map((word) => ({ timeMs: word.timeMs, text: word.text.trim() })),
    ).toEqual([
      { timeMs: 1000, text: "Hola" },
      { timeMs: 1400, text: "mundo" },
    ]);
  });
  it("decodes XML entities in TTML text", () => {
    const [line] = parseTtml('<p begin="1.0s">Rock &amp; Roll</p>');
    expect(line?.text).toBe("Rock & Roll");
  });
});
