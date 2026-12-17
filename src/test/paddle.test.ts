import { describe, expect, it } from "vitest";
import {
  BALL,
  BOTTOM_Y,
  H,
  MAX_SPEED,
  TOP_Y,
  W,
  WIN_POINTS,
  createState,
  step,
  type State,
} from "@/games/paddle/engine";

/** Ball heading straight down the middle towards player 1. */
function serving(): State {
  const state = createState();
  state.phase = "playing";
  state.ball = { x: (W - BALL) / 2, y: BOTTOM_Y - 20, vx: 0, vy: 120 };
  return state;
}

describe("Paddle rules", () => {
  it("returns the ball when the paddle is under it and counts the rally", () => {
    const state = serving();
    step(state, 0.3);
    expect(state.ball.vy).toBeLessThan(0);
    expect(state.rally).toBe(1);
    expect(state.points).toEqual([0, 0]);
  });

  it("gives the other player a point when the ball gets past", () => {
    const state = serving();
    state.p1x = 20;
    step(state, 1);
    expect(state.points).toEqual([0, 1]);
    expect(state.phase).toBe("serve");
  });

  it("gives player 1 a point when player 2 misses", () => {
    const state = serving();
    state.ball = { x: (W - BALL) / 2, y: TOP_Y + 20, vx: 0, vy: -120 };
    state.p2x = W - 20;
    step(state, 1);
    expect(state.points).toEqual([1, 0]);
  });

  it("ends the match when a player reaches 7 points", () => {
    const state = serving();
    state.points = [0, WIN_POINTS - 1];
    state.p1x = 20;
    step(state, 1);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(2);
  });

  it("bounces off the side walls and never gets faster than the top speed", () => {
    const state = serving();
    state.ball.vx = 400;
    for (let i = 0; i < 600; i += 1) {
      // Both paddles follow the ball, so the rally never ends.
      state.p1x = state.ball.x;
      state.p2x = state.ball.x;
      step(state, 1 / 60);
      expect(state.ball.x).toBeGreaterThanOrEqual(0);
      expect(state.ball.x).toBeLessThanOrEqual(W - BALL);
      expect(state.ball.y).toBeLessThan(H);
    }
    expect(state.rally).toBeGreaterThan(5);
    expect(state.speed).toBeLessThanOrEqual(MAX_SPEED);
    expect(state.bestRally).toBe(state.rally);
  });
});
