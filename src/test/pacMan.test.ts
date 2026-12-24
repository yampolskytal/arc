import { mouth } from "@/games/pacMan/mouth";
import { describe, expect, it } from "vitest";
import {
  COLS,
  LEFT,
  DOWN,
  MAZE,
  RIGHT,
  ROWS,
  UP,
  createState,
  step,
  type State,
} from "@/games/pacMan/engine";

const rng = () => 0.5;

function ghost(state: State, i: number) {
  const g = state.ghosts[i];
  if (!g) throw new Error("missing ghost");
  return g;
}

/** Puts a ghost on Pac-Man's tile. */
function ambush(state: State, i: number, scared: boolean) {
  Object.assign(ghost(state, i), {
    c: state.pac.c,
    r: state.pac.r,
    t: 0,
    dir: -1,
    state: "normal",
    scared,
  });
}

describe("Pac-Man maze", () => {
  it("is 19 by 21 and every dot can be reached", () => {
    expect(MAZE).toHaveLength(ROWS);
    expect(MAZE.every((row) => row.length === COLS)).toBe(true);

    const open = (c: number, r: number) => !"#-G".includes(MAZE[r]?.charAt(c) ?? "#");
    const seen = new Set<string>();
    const todo: [number, number][] = [[9, 15]];
    while (todo.length > 0) {
      const [c, r] = todo.pop() ?? [0, 0];
      const key = `${c},${r}`;
      if (seen.has(key) || !open(c, r)) continue;
      seen.add(key);
      todo.push([(c + 1) % COLS, r], [(c + COLS - 1) % COLS, r], [c, r + 1], [c, r - 1]);
    }
    MAZE.forEach((row, r) => {
      row.split("").forEach((ch, c) => {
        if (ch === "." || ch === "o") expect(seen.has(`${c},${r}`), `dot at ${c},${r}`).toBe(true);
      });
    });
  });
});

describe("Pac-Man rules", () => {
  it("scores 10 for a dot", () => {
    const state = createState();
    state.pac.want = RIGHT;
    step(state, 0.2, rng);
    expect(state.score).toBe(10);
  });

  it("cannot walk through walls", () => {
    const state = createState();
    state.pac.want = UP;
    step(state, 0.5, rng);
    expect([state.pac.c, state.pac.r, state.pac.t]).toEqual([9, 15, 0]);
  });

  it("scores 50 for a power pellet and scares the ghosts", () => {
    const state = createState();
    // Stand next to the bottom-left pellet, on a tile with its dot already eaten.
    state.cells[15 * COLS + 2] = " ";
    Object.assign(state.pac, { c: 2, r: 15, want: LEFT });
    step(state, 0.2, rng);
    expect(state.score).toBe(50);
    expect(ghost(state, 0).scared).toBe(true);
  });

  it("loses a life when a ghost catches Pac-Man", () => {
    const state = createState();
    ambush(state, 0, false);
    step(state, 0.02, rng);
    expect(state.lives).toBe(2);
    expect(state.phase).toBe("pause");
  });

  it("ends the game on the last life", () => {
    const state = createState();
    state.lives = 1;
    ambush(state, 0, false);
    step(state, 0.02, rng);
    expect(state.phase).toBe("over");
  });

  it("eats scared ghosts for 200, then 400", () => {
    const state = createState();
    state.fright = 5;
    ambush(state, 0, true);
    ambush(state, 1, true);
    step(state, 0.02, rng);
    expect(state.score).toBe(600);
    expect(state.lives).toBe(3);
    expect(ghost(state, 0).state).not.toBe("normal");
  });

  it("starts the next level when the last dot is eaten", () => {
    const state = createState();
    const full = state.dotsLeft;
    const last = 15 * COLS + 10;
    state.cells = state.cells.map((ch, i) => (i !== last && (ch === "." || ch === "o") ? " " : ch));
    state.dotsLeft = 1;
    state.pac.want = RIGHT;
    step(state, 0.2, rng);
    expect(state.level).toBe(2);
    expect(state.dotsLeft).toBe(full);
  });

  it("keeps the ghosts moving inside the maze", () => {
    const state = createState();
    Object.assign(state.pac, { c: 1, r: 19 });
    for (let i = 0; i < 60 * 40 && state.phase !== "over"; i += 1) {
      step(state, 1 / 60, rng);
      for (const g of state.ghosts) {
        expect("#-".includes(MAZE[g.r]?.charAt(g.c) ?? "#")).toBe(false);
      }
    }
    expect(state.ghosts.every((g) => g.state !== "house" || g.release > 0)).toBe(true);
  });
});

it("keeps the mouth open at rest and alternates while moving in the last direction", () => {
  const state = createState();
  expect(mouth(state.pac, 0).face).toBe(LEFT);
  for (const face of [LEFT, UP, RIGHT, DOWN]) {
    state.pac.face = face;
    state.pac.dir = -1;
    const still = mouth(state.pac, 0);
    expect(still.face).toBe(face);
    expect(still.rows[3]).toMatch(/\.+$/);
    expect(mouth(state.pac, 0.1)).toEqual(still);
    state.pac.dir = face;
    expect(mouth(state.pac, 0).rows).not.toEqual(mouth(state.pac, 0.1).rows);
  }
});
