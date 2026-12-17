import { describe, expect, it } from "vitest";
import {
  FLOORS,
  GOAL_FLOOR,
  JUMP_POINTS,
  KONG_FLOOR,
  LADDERS,
  START_BONUS,
  barrelSpeed,
  createState,
  step,
  surfaceY,
  type Input,
  type State,
} from "@/games/donkeyKong/engine";

const DT = 1 / 60;
const IDLE: Input = { move: 0, climb: 0, jump: false };
const noLadders = () => 0.99;

/** A game where Kong never throws, so the player can be tested alone. */
function quiet(level = 1): State {
  const state = createState(level);
  state.spawn = Infinity;
  return state;
}

function barrel(state: State, x: number, floor = 0) {
  state.barrels.push({ x, y: surfaceY(floor, x), floor, mode: "roll", vy: 0, scored: false });
}

function run(state: State, seconds: number, input: Input = IDLE, rng = noLadders) {
  for (let t = 0; t < seconds; t += DT) step(state, DT, input, rng);
}

describe("Donkey Kong stage", () => {
  it("has every ladder standing on one girder and reaching the next", () => {
    for (const ladder of LADDERS) {
      for (const index of [ladder.from, ladder.from + 1]) {
        const floor = FLOORS[index];
        expect(floor).toBeDefined();
        expect(ladder.x).toBeGreaterThan((floor?.xa ?? 0) + 4);
        expect(ladder.x).toBeLessThan((floor?.xb ?? 0) - 4);
      }
      expect(surfaceY(ladder.from + 1, ladder.x)).toBeLessThan(surfaceY(ladder.from, ladder.x));
    }
    for (let floor = 0; floor < GOAL_FLOOR; floor += 1) {
      expect(LADDERS.some((l) => l.from === floor)).toBe(true);
    }
  });

  it("can be climbed from the bottom to the top", () => {
    const state = quiet();
    for (let t = 0; t < 120 && state.phase === "playing"; t += DT) {
      const p = state.player;
      const ladder = LADDERS.find((l) => l.from === p.floor);
      if (!ladder) break;
      const gap = ladder.x - p.x;
      const input: Input =
        p.mode === "climb" || Math.abs(gap) < 2
          ? { move: 0, climb: 1, jump: false }
          : { move: gap > 0 ? 1 : -1, climb: 0, jump: false };
      step(state, DT, input, noLadders);
    }
    expect(state.phase).toBe("clear");
    expect(state.score).toBeGreaterThan(0);
    expect(state.score).toBeLessThanOrEqual(START_BONUS);
    run(state, 2);
    expect(state.level).toBe(2);
    expect(state.player.floor).toBe(0);
    expect(state.bonus).toBe(START_BONUS);
  });
});

describe("Donkey Kong rules", () => {
  it("keeps the player on the girder when walking", () => {
    const state = quiet();
    run(state, 10, { move: -1, climb: 0, jump: false });
    expect(state.player.x).toBe(4);
    run(state, 10, { move: 1, climb: 0, jump: false });
    expect(state.player.x).toBe(172);
    expect(state.player.y).toBe(surfaceY(0, 172));
  });

  it("jumps and lands back on the girder", () => {
    const state = quiet();
    const ground = state.player.y;
    step(state, DT, { move: 0, climb: 0, jump: true }, noLadders);
    run(state, 0.25);
    expect(state.player.y).toBeLessThan(ground - 8);
    run(state, 0.5);
    expect(state.player.mode).toBe("walk");
    expect(state.player.y).toBe(ground);
  });

  it("scores 100 for jumping over a barrel", () => {
    const state = quiet();
    barrel(state, state.player.x + 14);
    step(state, DT, { move: 0, climb: 0, jump: true }, noLadders);
    run(state, 0.8);
    expect(state.phase).toBe("playing");
    expect(state.lives).toBe(3);
    expect(state.score).toBe(JUMP_POINTS);
  });

  it("loses a life when a barrel hits, and the game ends after three", () => {
    const state = quiet();
    for (let lives = 2; lives >= 0; lives -= 1) {
      barrel(state, state.player.x + 14);
      run(state, 1);
      expect(state.lives).toBe(lives);
      run(state, 1.5);
    }
    expect(state.phase).toBe("over");
    expect(state.score).toBe(0);
  });

  it("rolls barrels down every girder and off the bottom", () => {
    const state = quiet();
    state.player.x = 170;
    barrel(state, 30, KONG_FLOOR);
    const seen = new Set<number>();
    for (let t = 0; t < 60 && state.barrels.length > 0; t += DT) {
      step(state, DT, { move: 0, climb: 0, jump: (state.barrels[0]?.x ?? 0) > 150 }, noLadders);
      const b = state.barrels[0];
      if (b) {
        seen.add(b.floor);
        expect(b.y).toBeLessThanOrEqual(surfaceY(b.floor, b.x));
      }
    }
    expect(state.barrels).toHaveLength(0);
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("lets barrels take a ladder down", () => {
    const state = quiet();
    barrel(state, 30, KONG_FLOOR);
    run(state, 2, IDLE, () => 0);
    expect(state.barrels[0]?.floor).toBe(KONG_FLOOR - 1);
    expect(state.barrels[0]?.x).toBeLessThan(100);
  });

  it("starts on the chosen level with faster barrels", () => {
    expect(createState(5).level).toBe(5);
    expect(barrelSpeed(5)).toBeGreaterThan(barrelSpeed(1));
  });
});
