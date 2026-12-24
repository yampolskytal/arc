import { describe, expect, it } from "vitest";
import {
  BALL,
  H,
  PADDLE_Y,
  TOP,
  W,
  createWorld,
  launch,
  step,
  type World,
} from "@/games/brickBlaster/engine";
import { COLS, LEVELS, type Level } from "@/games/brickBlaster/levels";

/** A ball flying straight up from just under the brick rows, in column 5. */
function flyingUp(level: Level): World {
  const world = createWorld(level, 1, () => 1);
  world.stuck = false;
  world.ball.x = 5.5 * 16 - BALL / 2;
  world.ball.y = TOP + level.rows.length * 8 + 6;
  world.ball.vx = 0;
  world.ball.vy = -world.speed;
  return world;
}

function run(world: World, seconds: number) {
  let destroyed = 0;
  let lost = false;
  for (let t = 0; t < seconds && !lost; t += 1 / 60) {
    const result = step(world, 1 / 60);
    destroyed += result.destroyed;
    lost = result.lost;
  }
  return { destroyed, lost };
}

describe("Brick Blaster rules", () => {
  it("smashes a brick of the ball's colour", () => {
    const world = flyingUp({ color: "c", rows: ["...........", ".....c....."] });
    expect(run(world, 0.2).destroyed).toBe(1);
    expect(world.remaining).toBe(0);
    expect(world.ball.vy).toBeGreaterThan(0);
  });

  it("bounces off a brick of another colour without breaking it", () => {
    const world = flyingUp({ color: "c", rows: ["...........", ".....p....."] });
    expect(run(world, 0.2).destroyed).toBe(0);
    expect(world.remaining).toBe(1);
    expect(world.ball.vy).toBeGreaterThan(0);
  });

  it("recolours the ball on a paint brick", () => {
    const world = flyingUp({ color: "c", rows: ["...........", ".....P....."] });
    run(world, 0.2);
    expect(world.ball.color).toBe("p");
  });

  it("leaves the paddle at an angle that depends on where the ball lands", () => {
    const land = (paddleOffset: number) => {
      const world = createWorld({ color: "c", rows: ["..........."] });
      world.stuck = false;
      world.ball.x = W / 2 - BALL / 2;
      world.ball.y = PADDLE_Y - 20;
      world.ball.vx = 0;
      world.ball.vy = world.speed;
      world.paddleX = W / 2 + paddleOffset;
      run(world, 0.3);
      return world.ball;
    };
    expect(land(0).vx).toBeCloseTo(0);
    expect(land(0).vy).toBeLessThan(0);
    // Paddle to the left of the ball: the ball lands on its right half and goes right.
    expect(land(-12).vx).toBeGreaterThan(0);
    expect(land(12).vx).toBeLessThan(0);
  });

  it("loses the ball when the paddle misses it", () => {
    const world = createWorld({ color: "c", rows: ["..........."] });
    launch(world);
    world.ball.vy = Math.abs(world.ball.vy);
    world.paddleX = 20;
    world.ball.x = W - 30;
    expect(run(world, 2).lost).toBe(true);
    expect(world.stuck).toBe(true);
  });

  it("keeps the ball inside the walls", () => {
    const world = createWorld(LEVELS[0] ?? { color: "c", rows: [] }, 1, () => 1);
    launch(world);
    for (let i = 0; i < 60 * 30; i += 1) {
      world.paddleX = world.ball.x;
      step(world, 1 / 60);
      expect(world.ball.x).toBeGreaterThanOrEqual(0);
      expect(world.ball.x).toBeLessThanOrEqual(W - BALL);
      expect(world.ball.y).toBeGreaterThanOrEqual(0);
      expect(world.ball.y).toBeLessThan(H);
    }
  });
});

describe("Brick Blaster levels", () => {
  it.each(LEVELS.map((level, i) => [i + 1, level] as const))(
    "level %i fits the field and every colour can be reached",
    (_n, level) => {
      expect(level.rows.every((row) => row.length === COLS)).toBe(true);
      expect(level.rows.length).toBeLessThanOrEqual(12);
      const all = level.rows.join("");
      expect(/[cpyv]/.test(all)).toBe(true);
      for (const color of ["c", "p", "y", "v"]) {
        if (all.includes(color) && color !== level.color) {
          expect(all).toContain(color.toUpperCase());
        }
      }
      // No row is a solid line the ball could get trapped above.
      expect(level.rows.every((row) => row.includes("."))).toBe(true);
    },
  );

  it.each(LEVELS.map((level, i) => [i + 1, level] as const))(
    "level %i can be cleared by a paddle that always returns the ball",
    (_n, level) => {
      const world = createWorld(level, 1, () => 1);
      launch(world);
      // Like a player, land each return on a different part of the paddle.
      let seed = 7;
      const random = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      let aim = 0;
      let falling = false;
      let lost = false;
      for (let t = 0; t < 900 && world.remaining > 0 && !lost; t += 1 / 60) {
        if (world.ball.vy > 0 && !falling) aim = (random() - 0.5) * 30;
        falling = world.ball.vy > 0;
        world.paddleX = world.ball.x + BALL / 2 + aim;
        lost = step(world, 1 / 60).lost;
      }
      expect(lost).toBe(false);
      expect(world.remaining).toBe(0);
    },
  );
});
