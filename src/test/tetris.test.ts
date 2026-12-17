import { describe, expect, it } from "vitest";
import {
  COLS,
  ROWS,
  TYPES,
  clearScore,
  createState,
  fallTime,
  hardDrop,
  move,
  rotate,
  softDrop,
  spawnPiece,
  step,
  type State,
} from "@/games/tetris/engine";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Fills the bottom `rows` rows, leaving columns 3-6 open for a flat I piece. */
function nearlyFull(state: State, rows: number) {
  for (let r = ROWS - rows; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const row = state.board[r];
      if (row && (c < 3 || c > 6)) row[c] = 1;
    }
  }
}

function filled(state: State): number {
  return state.board.flat().filter((cell) => cell !== 0).length;
}

describe("Tetris scoring", () => {
  it("pays 100, 300, 500 and 800 per level for 1 to 4 lines", () => {
    expect([1, 2, 3, 4].map((n) => clearScore(n, 1))).toEqual([100, 300, 500, 800]);
    expect(clearScore(4, 3)).toBe(2400);
  });

  it("clears a completed line and scores it", () => {
    const state = createState(1, seeded(1));
    nearlyFull(state, 1);
    state.piece = spawnPiece("I");
    const drop = ROWS - 1 - (state.piece.y + 1);
    hardDrop(state);
    expect(state.lines).toBe(1);
    expect(state.score).toBe(100 + drop * 2);
    expect(filled(state)).toBe(0);
  });

  it("clears four lines at once with an upright I piece", () => {
    const state = createState(2, seeded(1));
    for (let r = ROWS - 4; r < ROWS; r += 1) {
      for (let c = 0; c < COLS - 1; c += 1) {
        const row = state.board[r];
        if (row) row[c] = 1;
      }
    }
    state.piece = spawnPiece("I");
    rotate(state);
    while (move(state, 1)) {
      // slide to the right wall
    }
    const before = state.score;
    const y = state.piece.y;
    hardDrop(state);
    expect(state.lines).toBe(4);
    expect(state.score - before).toBeGreaterThanOrEqual(800 * 2);
    expect(state.score - before).toBeLessThan(800 * 2 + (ROWS - y) * 2);
    expect(filled(state)).toBe(0);
  });

  it("scores 1 per row for a soft drop", () => {
    const state = createState(1, seeded(1));
    expect(softDrop(state)).toBe(true);
    expect(softDrop(state)).toBe(true);
    expect(state.score).toBe(2);
  });

  it("goes up a level every 10 lines, from the chosen start level", () => {
    const state = createState(3, seeded(1));
    expect(state.level).toBe(3);
    for (let i = 0; i < 10; i += 1) {
      nearlyFull(state, 1);
      state.piece = spawnPiece("I");
      hardDrop(state);
    }
    expect(state.lines).toBe(10);
    expect(state.level).toBe(4);
    expect(fallTime(4)).toBeLessThan(fallTime(3));
  });
});

describe("Tetris movement", () => {
  it("stops at the walls", () => {
    const state = createState(1, seeded(1));
    state.piece = spawnPiece("O");
    let steps = 0;
    while (move(state, -1)) steps += 1;
    expect(steps).toBe(4);
    expect(state.piece.x).toBe(0);
    while (move(state, 1)) {
      // slide right
    }
    expect(state.piece.x).toBe(COLS - 2);
  });

  it("kicks off the wall when rotating against it", () => {
    const state = createState(1, seeded(1));
    state.piece = spawnPiece("I");
    rotate(state);
    while (move(state, 1)) {
      // slide right
    }
    expect(rotate(state)).toBe(true);
    const cells = state.piece.shape.flatMap((row, r) =>
      row.map((on, c) => (on ? state.piece.x + c : -1)).filter((x) => x >= 0 && r >= 0),
    );
    expect(Math.max(...cells)).toBe(COLS - 1);
    expect(Math.min(...cells)).toBe(COLS - 4);
  });

  it("falls by itself and locks on the floor", () => {
    const state = createState(1, seeded(1));
    state.piece = spawnPiece("O");
    for (let t = 0; t < 30 && filled(state) === 0; t += 1 / 60) step(state, 1 / 60);
    expect(filled(state)).toBe(4);
    expect(state.board[ROWS - 1]?.filter(Boolean)).toHaveLength(2);
    expect(state.score).toBe(0);
  });

  it("deals every shape once in each run of seven", () => {
    const state = createState(1, seeded(5));
    const dealt = [state.piece.type];
    for (let i = 0; i < 6; i += 1) {
      hardDrop(state);
      dealt.push(state.piece.type);
    }
    expect([...dealt].sort()).toEqual([...TYPES].sort());
  });

  it("ends the game when the stack reaches the top", () => {
    const state = createState(1, seeded(1));
    for (let i = 0; i < 40 && state.phase === "playing"; i += 1) {
      state.piece = spawnPiece("O");
      hardDrop(state);
    }
    expect(state.phase).toBe("over");
    const score = state.score;
    hardDrop(state);
    expect(move(state, 1)).toBe(false);
    expect(state.score).toBe(score);
  });
});
