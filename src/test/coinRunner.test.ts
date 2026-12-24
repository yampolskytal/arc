import { describe, expect, it } from "vitest";
import {
  COIN_POINTS,
  GROUND,
  PIXELS_PER_POINT,
  RUNNER_W,
  RUNNER_X,
  createState,
  speedAt,
  step,
  type Input,
  type State,
} from "@/games/coinRunner/engine";

const DT = 1 / 60;
const IDLE: Input = { jump: false, held: false };

/** A run with nothing on the track. */
function empty(): State {
  const state = createState();
  state.nextIn = Infinity;
  return state;
}

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function peak(state: State, held: boolean): number {
  let top = GROUND;
  step(state, DT, { jump: true, held: true }, () => 0);
  for (let i = 0; i < 90; i += 1) {
    step(state, DT, { jump: false, held }, () => 0);
    top = Math.min(top, state.runner.y);
  }
  return GROUND - top;
}

describe("Coin Runner rules", () => {
  it("scores one point per 10 pixels run", () => {
    const state = empty();
    for (let i = 0; i < 120; i += 1) step(state, DT, IDLE, () => 0);
    expect(state.score).toBe(Math.floor(state.distance / PIXELS_PER_POINT));
    expect(state.score).toBeGreaterThan(15);
  });

  it.each(["star", "oxygen", "flag"] as const)("adds 25 points for a %s", (kind) => {
    const state = empty();
    state.pickups.push({ kind, x: RUNNER_X + 5, y: GROUND - 6 });
    step(state, DT, IDLE, () => 0);
    expect(state.coins).toBe(1);
    expect(state.pickups).toHaveLength(0);
    expect(state.score).toBe(COIN_POINTS);
  });

  it("jumps higher when the button is held than when it is tapped", () => {
    const high = peak(empty(), true);
    const low = peak(empty(), false);
    expect(high).toBeGreaterThan(30);
    expect(low).toBeLessThan(high - 10);
  });

  it("lands back on the ground and can jump again", () => {
    const state = empty();
    peak(state, true);
    expect(state.runner.grounded).toBe(true);
    expect(state.runner.y).toBe(GROUND);
  });

  it.each(["rock", "satellite", "crater"] as const)("ends the run on hitting a %s", (kind) => {
    const state = empty();
    state.obstacles.push({ kind, x: RUNNER_X + 30, y: GROUND - 15, w: 13, h: 15 });
    for (let i = 0; i < 60; i += 1) step(state, DT, IDLE, () => 0);
    expect(state.phase).toBe("over");
    const frozen = state.score;
    step(state, DT, IDLE, () => 0);
    expect(state.score).toBe(frozen);
  });

  it.each(["rock", "satellite", "crater"] as const)("clears a %s with a jump", (kind) => {
    const state = empty();
    state.obstacles.push({ kind, x: RUNNER_X + 30, y: GROUND - 20, w: 18, h: 20 });
    step(state, DT, { jump: true, held: true }, () => 0);
    for (let i = 0; i < 90; i += 1) step(state, DT, { jump: false, held: true }, () => 0);
    expect(state.phase).toBe("playing");
  });

  it("treats a shallow crater as a gap that must be jumped", () => {
    const state = empty();
    state.obstacles.push({ kind: "crater", x: RUNNER_X + 30, y: GROUND - 2, w: 26, h: 4 });
    for (let i = 0; i < 90; i += 1) step(state, DT, IDLE, () => 0);
    expect(state.phase).toBe("over");
    const jumper = empty();
    jumper.obstacles.push({ kind: "crater", x: RUNNER_X + 30, y: GROUND - 2, w: 26, h: 4 });
    step(jumper, DT, { jump: true, held: true }, () => 0);
    for (let i = 0; i < 90; i += 1) step(jumper, DT, { jump: false, held: true }, () => 0);
    expect(jumper.phase).toBe("playing");
  });

  it("speeds up as active running time passes, up to a cap", () => {
    expect(speedAt(0)).toBe(95);
    expect(speedAt(10)).toBe(120);
    const state = empty();
    for (let i = 0; i < 600; i += 1) step(state, DT, IDLE, () => 0);
    expect(state.elapsed).toBeCloseTo(10);
    expect(state.speed).toBeCloseTo(120);
    expect(speedAt(1e9)).toBe(speedAt(1e8));
  });

  it.each([1, 2, 3, 4, 5])("is always survivable for a careful player (track %i)", (seed) => {
    const state = createState();
    const rng = seeded(seed * 7919);
    let held = false;
    for (let i = 0; i < 60 * 120 && state.phase === "playing"; i += 1) {
      const next = state.obstacles.find((o) => o.x + o.w > RUNNER_X);
      const gap = next ? next.x - (RUNNER_X + RUNNER_W) : Infinity;
      const jump =
        next !== undefined && state.runner.grounded && gap < state.speed * 0.2 && gap > -4;
      if (jump) held = true;
      else if (state.runner.grounded) held = false;
      step(state, DT, { jump, held }, rng);
    }
    expect(state.phase).toBe("playing");
    expect(state.speed).toBe(speedAt(1e9));
    expect(state.coins).toBeGreaterThan(0);
  });
});

it("keeps jump height, input buffer and distance identical at 20 and 60 fps", () => {
  const slow = empty();
  const normal = empty();
  for (let i = 0; i < 16; i++) {
    step(slow, 3 * DT, { jump: i === 0, held: true }, () => 0);
    for (let j = 0; j < 3; j++) {
      step(normal, DT, { jump: i === 0 && j === 0, held: true }, () => 0);
    }
    expect(slow).toEqual(normal);
  }
});
