import type { BallColor, Level } from "./levels";

/** Ball size in cells. */
export const BALL = 0.5;
/** Cells per second, before the speed-up on later laps. */
export const SPEED_Y = 7;
export const SPEED_X = 5.5;
export const POINTS_PER_BLOCK = 10;

const EPS = 1e-6;

export interface World {
  cols: number;
  rows: number;
  /** Row-major cells, one character each (see Level.rows). */
  cells: string[];
  /** Blocks still to smash. */
  remaining: number;
  startX: number;
  startY: number;
  ball: { x: number; y: number; vy: number; color: BallColor };
}

export interface StepResult {
  destroyed: number;
  died: boolean;
}

function isBlock(ch: string): ch is BallColor {
  return ch === "r" || ch === "g" || ch === "b" || ch === "y";
}

export function createWorld(level: Level): World {
  const rows = level.rows.length;
  const cols = level.rows[0]?.length ?? 0;
  const cells: string[] = [];
  let startX = 0;
  let startY = 0;
  let remaining = 0;
  level.rows.forEach((row, r) => {
    for (let c = 0; c < cols; c += 1) {
      let ch = row.charAt(c) || ".";
      if (ch === "s") {
        startX = c + (1 - BALL) / 2;
        startY = r + (1 - BALL) / 2;
        ch = ".";
      }
      if (isBlock(ch)) remaining += 1;
      cells.push(ch);
    }
  });
  return {
    cols,
    rows,
    cells,
    remaining,
    startX,
    startY,
    ball: { x: startX, y: startY, vy: -1, color: level.color },
  };
}

/** Puts the ball back on its start spot, keeping its colour. */
export function resetBall(world: World): void {
  world.ball.x = world.startX;
  world.ball.y = world.startY;
  world.ball.vy = -1;
}

export function cellAt(world: World, c: number, r: number): string {
  if (c < 0 || r < 0 || c >= world.cols || r >= world.rows) return "#";
  return world.cells[r * world.cols + c] ?? "#";
}

/** The solid cell the ball overlaps at (x, y), nearest to its centre. */
function touched(world: World, x: number, y: number): { c: number; r: number; ch: string } | null {
  const c0 = Math.floor(x);
  const c1 = Math.floor(x + BALL - EPS);
  const r0 = Math.floor(y);
  const r1 = Math.floor(y + BALL - EPS);
  const cx = x + BALL / 2;
  const cy = y + BALL / 2;
  let best: { c: number; r: number; ch: string } | null = null;
  let bestDist = Infinity;
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const ch = cellAt(world, c, r);
      if (ch === ".") continue;
      const dist = (c + 0.5 - cx) ** 2 + (r + 0.5 - cy) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = { c, r, ch };
      }
    }
  }
  return best;
}

function hit(world: World, cell: { c: number; r: number; ch: string }, result: StepResult): void {
  const { ch } = cell;
  if (ch === "x") {
    result.died = true;
  } else if (isBlock(ch)) {
    // Only a ball of the same colour smashes a block.
    if (ch === world.ball.color) {
      world.cells[cell.r * world.cols + cell.c] = ".";
      world.remaining -= 1;
      result.destroyed += 1;
    }
  } else if (ch !== "#") {
    // Paint block: the ball takes its colour.
    world.ball.color = ch.toLowerCase() as BallColor;
  }
}

/**
 * Advances the ball. It always bounces up and down by itself; `steer` (-1, 0, 1)
 * is the only thing the player controls.
 */
export function step(world: World, dt: number, steer: number, speed = 1): StepResult {
  const result: StepResult = { destroyed: 0, died: false };
  const ball = world.ball;
  const parts = Math.max(1, Math.ceil((dt * SPEED_Y * speed) / 0.2));
  const h = dt / parts;

  for (let i = 0; i < parts && !result.died; i += 1) {
    if (steer !== 0) {
      const nx = ball.x + steer * SPEED_X * speed * h;
      const side = touched(world, nx, ball.y);
      if (side) hit(world, side, result);
      else ball.x = nx;
      if (result.died) break;
    }

    const ny = ball.y + ball.vy * SPEED_Y * speed * h;
    const block = touched(world, ball.x, ny);
    if (block) {
      hit(world, block, result);
      ball.y = ball.vy > 0 ? Math.floor(ny + BALL) - BALL : Math.floor(ny) + 1;
      ball.vy = -ball.vy;
    } else {
      ball.y = ny;
    }
  }
  return result;
}
