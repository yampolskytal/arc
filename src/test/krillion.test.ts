import { describe, expect, it } from "vitest";
import { createWorld, step } from "@/games/krillion/engine";
import { COLS, LEVELS, ROWS, type Level } from "@/games/krillion/levels";

function run(level: Level, seconds: number) {
  const world = createWorld(level);
  let destroyed = 0;
  let died = false;
  for (let t = 0; t < seconds && !died; t += 1 / 60) {
    const result = step(world, 1 / 60, 0);
    destroyed += result.destroyed;
    died = result.died;
  }
  return { world, destroyed, died };
}

describe("Krillion rules", () => {
  it("smashes a block of the ball's colour", () => {
    const { world, destroyed } = run({ color: "r", rows: [".r.", "...", ".s."] }, 2);
    expect(destroyed).toBe(1);
    expect(world.remaining).toBe(0);
  });

  it("bounces off a block of another colour without breaking it", () => {
    const { world, destroyed } = run({ color: "r", rows: [".b.", "...", ".s."] }, 2);
    expect(destroyed).toBe(0);
    expect(world.remaining).toBe(1);
  });

  it("recolours the ball on a paint block so it can smash that colour", () => {
    // Up into the blue paint block, back down onto the blue block.
    const { world, destroyed } = run({ color: "r", rows: [".B.", ".s.", "...", ".b."] }, 2);
    expect(world.ball.color).toBe("b");
    expect(destroyed).toBe(1);
  });

  it("loses the ball on a skull", () => {
    expect(run({ color: "r", rows: [".x.", "...", ".s."] }, 2).died).toBe(true);
  });

  it("keeps the ball inside the field", () => {
    const { world } = run({ color: "r", rows: ["...", ".s.", "..."] }, 5);
    expect(world.ball.y).toBeGreaterThanOrEqual(0);
    expect(world.ball.y).toBeLessThanOrEqual(2.5);
  });
});

describe("Krillion levels", () => {
  it.each(LEVELS.map((level, i) => [i + 1, level] as const))(
    "level %i is well formed and every colour can be reached",
    (_n, level) => {
      expect(level.rows).toHaveLength(ROWS);
      expect(level.rows.every((row) => row.length === COLS)).toBe(true);
      const all = level.rows.join("");
      expect(all.split("s")).toHaveLength(2);
      expect(/[rgby]/.test(all)).toBe(true);
      for (const color of ["r", "g", "b", "y"]) {
        if (all.includes(color) && color !== level.color) {
          expect(all).toContain(color.toUpperCase());
        }
      }
    },
  );
});
