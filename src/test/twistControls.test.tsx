import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TwistContest from "@/games/TwistContest";
import { GAMES } from "@/games/registry";
import type { Pose } from "@/games/twistContest/engine";

vi.mock("@/games/twistContest/art", () => ({
  GoldenTrophy: () => null,
  Diner: ({ one, two }: { one: Pose; two: Pose }) => (
    <div data-testid="poses">
      {one.step},{two.step}
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function contest() {
  let now = 0;
  let frame: FrameRequestCallback;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    frame = fn;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const setScore = vi.fn();
  render(
    <TwistContest
      game={GAMES.find((g) => g.id === "twist-contest")!}
      score={0}
      setScore={setScore}
    />,
  );
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  const tick = (ms: number) => {
    now += ms;
    act(() => frame(now));
  };
  return { key, tick, setScore };
}

it.each([
  ["ArrowLeft", "-1,0"],
  ["a", "0,-1"],
])("routes %s to only its own dancer and resets on Enter", (input, poses) => {
  const { key, tick, setScore } = contest();
  key("Enter");
  tick(2000);
  expect(key(input)).toBe(false);
  tick(100);
  expect(screen.getByTestId("poses")).toHaveTextContent(poses);
  expect(setScore).toHaveBeenLastCalledWith(100);
  tick(60000);
  expect(screen.getByTestId("twist-results")).toHaveTextContent("LOSER");
  expect(screen.getByText("Press ENTER to restart")).toBeVisible();
  expect(screen.getByText("MISS STREAK 7/7")).toBeVisible();
  key("Enter");
  expect(screen.queryByTestId("twist-results")).toBeNull();
  expect(screen.getAllByText("MISS STREAK 0/7")).toHaveLength(2);
  expect(screen.getByTestId("poses")).toHaveTextContent("0,0");
  expect(setScore).toHaveBeenLastCalledWith(0);
  tick(2000);
  key(input);
  expect(setScore).toHaveBeenLastCalledWith(100);
});

it("ignores WASD in solo and retains solo mode on restart", () => {
  const { key, tick, setScore } = contest();
  key("p");
  key("Enter");
  tick(2000);
  key("a");
  tick(75);
  expect(screen.getByTestId("poses")).toHaveTextContent("0,0");
  key("ArrowLeft");
  tick(75);
  expect(screen.getByTestId("poses")).toHaveTextContent("-1,0");
  expect(setScore).toHaveBeenLastCalledWith(100);
  tick(60000);
  key("Enter");
  expect(screen.queryByLabelText("Player 2 dance pad")).toBeNull();
  expect(screen.getByTestId("poses")).toHaveTextContent("0,0");
});
