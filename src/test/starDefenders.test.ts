import { describe, expect, it } from "vitest";
import {
  COLS,
  INV_H,
  INV_W,
  PITCH_X,
  PITCH_Y,
  PLAYER_W,
  PLAYER_Y,
  ROWS,
  W,
  createState,
  rowPoints,
  position,
  step,
  type State,
} from "@/games/starDefenders/engine";

const idle = { move: 0, fire: false };
const rng = () => 0.5;

/** Puts a player shot just under the invader at (col, row). */
function shootAt(state: State, col: number, row: number) {
  state.bullets.push({
    x: state.fx + col * PITCH_X + INV_W / 2,
    y: state.fy + row * PITCH_Y + INV_H + 1,
  });
  step(state, 0.02, idle, rng);
}

describe("Star Defenders rules", () => {
  it("scores 10, 20 and 30 points by invader row", () => {
    expect([rowPoints(4), rowPoints(3), rowPoints(2), rowPoints(1), rowPoints(0)]).toEqual([
      10, 10, 20, 20, 30,
    ]);
  });

  it("destroys the invader a shot hits and adds its points", () => {
    const state = createState();
    shootAt(state, 2, ROWS - 1);
    expect(state.alive[(ROWS - 1) * COLS + 2]).toBe(false);
    expect(state.score).toBe(10);
    expect(state.bullets).toHaveLength(0);
  });

  it("costs a life when a bomb hits the ship", () => {
    const state = createState();
    state.bombs.push({ x: state.player.x + PLAYER_W / 2, y: PLAYER_Y - 2 });
    step(state, 0.05, idle, rng);
    expect(state.lives).toBe(2);
    expect(state.phase).toBe("playing");
  });

  it("ends the game on the last life", () => {
    const state = createState();
    state.lives = 1;
    state.bombs.push({ x: state.player.x + PLAYER_W / 2, y: PLAYER_Y - 2 });
    step(state, 0.05, idle, rng);
    expect(state.phase).toBe("over");
  });

  it("ends the game when the invaders reach the ship", () => {
    const state = createState();
    state.fy = PLAYER_Y - (ROWS - 1) * PITCH_Y - INV_H;
    step(state, 1, idle, rng);
    expect(state.phase).toBe("over");
  });

  it("drops a row and turns around at the edge", () => {
    const state = createState();
    state.fx = W - 4 - ((COLS - 1) * PITCH_X + INV_W);
    const before = state.fy;
    step(state, 0.7, idle, rng);
    expect(state.fy).toBeGreaterThan(before);
    expect(state.dir).toBe(-1);
  });

  it("starts the next wave when every invader is gone", () => {
    const state = createState();
    state.alive = state.alive.map((_, i) => i === 0);
    shootAt(state, 0, 0);
    expect(state.score).toBe(30);
    expect(state.wave).toBe(2);
    expect(state.alive.every(Boolean)).toBe(true);
  });
});

describe("fleet progression", () => {
  it("introduces denser waves, lateral scouts and aimed fire", () => {
    const early = createState(),
      s = createState(3);
    expect(s.alive.filter(Boolean).length).toBeGreaterThan(early.alive.filter(Boolean).length);
    const fast = position(s, COLS * 2),
      zig = position(s, COLS);
    step(s, 0.2, idle, rng);
    expect(position(s, COLS * 2).x - fast.x).toBeGreaterThan(position(s, COLS).x - zig.x);
    expect(position(s, COLS).x).toBeGreaterThan(zig.x);
    s.bombTimer = 0;
    early.bombTimer = 0;
    step(s, 0.001, idle, () => 0);
    step(early, 0.001, idle, () => 0);
    expect(s.bombs[0]?.vx).toBeGreaterThan(0);
    expect(s.bombTimer).toBeLessThan(early.bombTimer);
  });
  it("absorbs two hits with armor, scores on destruction", () => {
    const s = createState(4);
    shootAt(s, 0, 0);
    shootAt(s, 0, 0);
    expect(s.score).toBe(0);
    expect(s.fleet[0]?.hp).toBe(1);
    expect(s.fleet[0]?.flash).toBeGreaterThan(0);
    shootAt(s, 0, 0);
    expect(s.score).toBe(30);
    expect(s.blasts.length).toBe(1);
  });
  it("alternates boss attacks on fifth waves and awards a single defeat bonus", () => {
    for (let wave = 1; wave <= 15; wave++) expect(!!createState(wave).boss).toBe(wave % 5 === 0);
    const s = createState(5);
    const boss = s.boss!;
    s.bombTimer = 0;
    step(s, 0.01, idle, rng);
    expect(s.bombs.map((b) => b.vx)).toEqual([-34, 0, 34]);
    s.bombTimer = 0;
    s.bombs = [];
    step(s, 0.01, idle, rng);
    expect(s.bombs).toHaveLength(2);
    for (let i = 0; i < boss.max; i++) {
      s.bullets.push({ x: boss.x + 22, y: boss.y + 12 });
      step(s, 0.005, idle, rng);
      expect(boss.hp).toBe(boss.max - i - 1);
    }
    expect(s.wave).toBe(6);
    expect(s.score).toBe(750);
    expect(s.boss).toBeNull();
    expect(s.bombs).toHaveLength(0);
    expect(createState(5).boss?.hp).toBe(boss.max);
    expect(createState().score).toBe(0);
  });
});
