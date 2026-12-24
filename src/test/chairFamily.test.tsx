import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import DonkeyKong from "@/games/DonkeyKong";
import * as engine from "@/games/donkeyKong/engine";
import { family, reunionLift } from "@/games/donkeyKong/family";
import { getGame } from "@/games/registry";
import { MAN } from "@/games/shared/sprites";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("fits all four heights on the goal girder with Dad's ladder clear", () => {
  const goal = engine.FLOORS[engine.GOAL_FLOOR]!;
  const ladder = engine.LADDERS.find((l) => l.from === engine.GOAL_FLOOR - 1)!;
  const occupied = new Set<number>();
  expect([...family].sort((a, b) => b.rows.length - a.rows.length).map((f) => f.name)).toEqual([
    "Brother",
    "Daughter",
    "Mom",
    "Younger sister",
  ]);
  expect(new Set(family.map((f) => f.rows.length)).size).toBe(4);
  for (const { offset, rows } of family) {
    const width = rows[0].length;
    expect(rows.every((row) => row.length === width)).toBe(true);
    expect(goal.ya - rows.length - reunionLift(0.3)).toBeGreaterThanOrEqual(0);
    for (let x = goal.xa + offset; x < goal.xa + offset + width; x++) {
      expect(x >= goal.xa && x < goal.xb).toBe(true);
      expect(x < ladder.x - MAN[0]!.length / 2 || x >= ladder.x + MAN[0]!.length / 2).toBe(true);
      expect(occupied.has(x)).toBe(false);
      occupied.add(x);
    }
  }
});

it("draws the family and Dad hopping on a normal clear, then continues and restarts", () => {
  const state = engine.createState();
  const last = engine.LADDERS.find((l) => l.from === engine.GOAL_FLOOR - 1)!;
  Object.assign(state.player, {
    x: last.x,
    y: engine.surfaceY(last.from, last.x),
    floor: last.from,
  });
  state.spawn = Infinity;
  const create = vi
    .spyOn(engine, "createState")
    .mockReturnValueOnce(state)
    .mockReturnValueOnce(state);
  const pixels = new Map<number, number>();
  const ctx = {
    drawImage: () => pixels.clear(),
    setTransform: vi.fn(),
    fillRect: (x: number, y: number) => {
      pixels.set(x, Math.min(pixels.get(x) ?? Infinity, y));
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  let now = performance.now() + 20;
  const tick = (frames: number) =>
    act(() => {
      for (let i = 0; i < frames; i++) frame((now += 50));
    });
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  const score = vi.fn();
  render(<DonkeyKong game={getGame("donkey-kong")!} score={0} setScore={score} />);
  const tops = () =>
    [
      ...family.map(
        (f) => engine.FLOORS[engine.GOAL_FLOOR]!.xa + f.offset + f.rows[0].search(/[^.]/),
      ),
      last.x,
    ].map((x) => pixels.get(x));
  tick(1);
  expect(tops().slice(0, 4)).toEqual([13, 11, 9, 15]);
  key("Enter");
  key("ArrowUp");
  for (let i = 0; i < 30 && state.phase === "playing"; i++) tick(1);
  fireEvent.keyUp(document.activeElement!, { key: "ArrowUp" });
  expect(screen.getByText("FAMILY REUNITED!")).toBeVisible();
  expect(state.player.floor).toBe(engine.GOAL_FLOOR);
  expect(state.lives).toBe(engine.START_LIVES);
  const standing = tops();
  tick(6);
  expect(tops()).toEqual(standing.map((y) => y! - 4));
  expect(state.player.y).toBe(engine.FLOORS[engine.GOAL_FLOOR]!.ya);
  tick(33);
  expect(state.level).toBe(2);
  expect(screen.queryByText("FAMILY REUNITED!")).toBeNull();
  expect(score.mock.calls.filter(([points]) => points > 0)).toEqual([[engine.START_BONUS]]);
  state.phase = "over";
  tick(1);
  key("Enter");
  tick(1);
  expect(create.mock.results.at(-1)?.value).toMatchObject({
    level: 1,
    score: 0,
    phase: "playing",
    player: { floor: 0 },
  });
  expect(tops().slice(0, 4)).toEqual([13, 11, 9, 15]);
});
