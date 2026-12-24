import Paddle from "@/games/Paddle";
import { BOTTOM_Y, PADDLE_W, W } from "@/games/paddle/engine";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GameShell } from "@/components/arcade/GameShell";
import { readHighScore, useHighScore } from "@/games/highScore";
import PixelMines from "@/games/PixelMines";
import { getGame } from "@/games/registry";
import type { GameProps } from "@/games/types";

vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/games/components", () => ({
  GAME_COMPONENTS: {
    paddle: ({ setScore }: GameProps) => (
      <>
        <button onClick={() => setScore(100)}>Record</button>
        <button onClick={() => setScore(0)}>Next match</button>
      </>
    ),
  },
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("leaves the previous record holder intact after an internal restart", () => {
  render(<GameShell game={getGame("paddle")!} />);
  const input = document.getElementById("player-name")!;
  fireEvent.change(input, { target: { value: "PAT" } });
  fireEvent.click(screen.getByText("Record"));
  fireEvent.click(screen.getByText("Next match"));
  fireEvent.change(input, { target: { value: "SAM" } });
  expect(readHighScore("paddle")).toEqual({ score: 100, name: "PAT" });
});

it("keeps the session best when storage writes fail", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const { result } = renderHook(() => useHighScore("paddle"));
  act(() => {
    expect(result.current.submit(50, "PAT")).toBe(true);
    expect(result.current.submit(5, "SAM")).toBe(false);
    result.current.rename("P");
  });
  expect(result.current.high).toEqual({ score: 50, name: "P" });
});

it("awards the Pixel Mines clear bonus only once", () => {
  const setScore = vi.fn();
  vi.spyOn(Math, "random").mockReturnValue(0);
  render(<PixelMines game={getGame("pixel-mines")!} score={0} setScore={setScore} />);
  const cell = (n: number) => screen.getByTestId("mine-cell-" + n);
  // With the top left protected, zero always chooses the first eligible mine.
  for (let i = 0; i < 64; i++)
    if (![2, 3, 4, 5, 6, 7, 10, 11].includes(i)) fireEvent.click(cell(i));
  expect(screen.getByText("ZONE SECURED!")).toBeVisible();
  expect(setScore).toHaveBeenCalled();
  setScore.mockClear();
  fireEvent.click(cell(0));
  expect(setScore).not.toHaveBeenCalled();
});

it("starts a fresh Paddle match without movement held in the previous mode", () => {
  const fillRect = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect,
  } as unknown as CanvasRenderingContext2D);
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  render(<Paddle game={getGame("paddle")!} score={0} setScore={vi.fn()} />);
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  key("ArrowRight");
  const now = performance.now();
  act(() => frame(now + 40));
  const x = () => fillRect.mock.calls.find(([, y, w]) => y === BOTTOM_Y && w === PADDLE_W)?.[0];
  const centre = Math.round((W - PADDLE_W) / 2);
  expect(x()).toBeGreaterThan(centre);
  fillRect.mockClear();
  key("2");
  key("Enter");
  act(() => frame(now + 80));
  expect(x()).toBe(centre);
});
