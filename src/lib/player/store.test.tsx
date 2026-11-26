import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setPlayerState, usePlayer } from "./store";

function Probe() {
  const { isPlaying, buffering } = usePlayer((s) => ({
    isPlaying: s.isPlaying,
    buffering: s.buffering,
  }));
  return <p>{`${isPlaying ? "playing" : "paused"}-${buffering ? "buffering" : "idle"}`}</p>;
}

describe("player store", () => {
  it("does not loop when a selector builds a new object", () => {
    render(<Probe />);
    expect(screen.getByText("paused-idle")).toBeInTheDocument();

    act(() => setPlayerState({ positionMs: 1234 }));

    expect(screen.getByText("paused-idle")).toBeInTheDocument();
  });
});
