import { describe, expect, it } from "vitest";
import { nextIndex, previousIndex, shuffleAround } from "./queue";
import type { Track } from "@/lib/liner/model";

const t = (id: string): Track => ({ id, title: id, artists: "a", coverUrl: "", durationMs: 1000 });

describe("player queue", () => {
  it("keeps the playing song first when shuffling", () => {
    const q = ["a", "b", "c", "d", "e"].map(t);
    const out = shuffleAround(q, 2);
    expect(out[0]?.id).toBe("c");
    expect(out.map((x) => x.id).sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("stops at the end without repeat and wraps with repeat all", () => {
    expect(nextIndex(3, 2, "off")).toBeNull();
    expect(nextIndex(3, 2, "all")).toBe(0);
    expect(nextIndex(3, 0, "off")).toBe(1);
  });
  it("goes back to the last song from the first with repeat all", () => {
    expect(previousIndex(3, 0, "all")).toBe(2);
    expect(previousIndex(3, 0, "off")).toBe(0);
  });
});
