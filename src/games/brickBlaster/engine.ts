import type { BlockColor, Level } from "./levels";

/** Playfield in game pixels. */
export const W = 176;
export const H = 240;
export const BRICK_W = 16;
export const BRICK_H = 8;
/** Gap above the first row of bricks. */
export const TOP = 16;
export const PADDLE_W = 32;
export const PADDLE_H = 4;
export const PADDLE_Y = H - 16;
export const BALL = 5;
export const POINTS_PER_BRICK = 10;

const BASE_SPEED = 125;
const MAX_ANGLE = (60 * Math.PI) / 180;
const EPS = 1e-6;

export interface World {
  cols: number;
  rows: number;
  /** Row-major bricks, one character each (see Level.rows). */
  cells: string[];
  /** Coloured bricks still to smash. */
  remaining: number;
  /** Paddle centre. */
  paddleX: number;
  speed: number;
  /** The ball rides on the paddle until it is launched. */
  stuck: boolean;
  /** Seconds since the ball last hit the paddle or broke a brick. */
  stall: number;
  nudge: 1 | -1;
  ball: { x: number; y: number; vx: number; vy: number; color: BlockColor };
}

export interface StepResult {
  destroyed: number;
  /** The ball fell past the paddle. */
  lost: boolean;
}

function isBrick(ch: string): ch is BlockColor {
  return ch === "c" || ch === "p" || ch === "y" || ch === "v";
}

export function clampPaddle(x: number): number {
  return Math.max(PADDLE_W / 2, Math.min(W - PADDLE_W / 2, x));
}

export function createWorld(level: Level, speed = 1): World {
  const cols = level.rows[0]?.length ?? 0;
  const cells = level.rows.flatMap((row) => row.split(""));
  return {
    cols,
    rows: level.rows.length,
    cells,
    remaining: cells.filter(isBrick).length,
    paddleX: W / 2,
    speed: BASE_SPEED * speed,
    stuck: true,
    stall: 0,
    nudge: 1,
    ball: { x: W / 2 - BALL / 2, y: PADDLE_Y - BALL, vx: 0, vy: 0, color: level.color },
  };
}

/** Sends the ball up off the paddle. */
export function launch(world: World): void {
  if (!world.stuck) return;
  world.stuck = false;
  world.stall = 0;
  world.ball.vx = world.speed * Math.sin(0.3) * world.nudge;
  world.ball.vy = -world.speed * Math.cos(0.3);
  world.nudge = world.nudge === 1 ? -1 : 1;
}

export function cellAt(world: World, c: number, r: number): string {
  if (c < 0 || r < 0 || c >= world.cols || r >= world.rows) return ".";
  return world.cells[r * world.cols + c] ?? ".";
}

/** The brick the ball overlaps at (x, y), nearest to its centre. */
function touched(world: World, x: number, y: number): { c: number; r: number; ch: string } | null {
  const c0 = Math.floor(x / BRICK_W);
  const c1 = Math.floor((x + BALL - EPS) / BRICK_W);
  const r0 = Math.floor((y - TOP) / BRICK_H);
  const r1 = Math.floor((y + BALL - EPS - TOP) / BRICK_H);
  const cx = x + BALL / 2;
  const cy = y + BALL / 2;
  let best: { c: number; r: number; ch: string } | null = null;
  let bestDist = Infinity;
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const ch = cellAt(world, c, r);
      if (ch === ".") continue;
      const dist =
        ((c + 0.5) * BRICK_W - cx) ** 2 + (TOP + (r + 0.5) * BRICK_H - cy) ** 2;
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
  if (isBrick(ch)) {
    // Only a ball of the same colour smashes a brick.
    if (ch === world.ball.color) {
      world.cells[cell.r * world.cols + cell.c] = ".";
      world.remaining -= 1;
      world.stall = 0;
      result.destroyed += 1;
    }
  } else if (ch !== "#") {
    // Paint brick: the ball takes its colour.
    world.ball.color = ch.toLowerCase() as BlockColor;
  }

  // A ball stuck in a loop gets knocked onto a new path.
  if (world.stall > 10) {
    const { ball } = world;
    const turn = 0.35 * world.nudge;
    const vx = ball.vx * Math.cos(turn) - ball.vy * Math.sin(turn);
    let vy = ball.vx * Math.sin(turn) + ball.vy * Math.cos(turn);
    if (Math.abs(vy) < world.speed * 0.35) vy = (vy < 0 ? -1 : 1) * world.speed * 0.5;
    ball.vy = vy;
    ball.vx = (vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, world.speed ** 2 - vy ** 2));
    world.nudge = world.nudge === 1 ? -1 : 1;
    world.stall = 6;
  }
}

function tick(world: World, h: number, result: StepResult): void {
  const { ball } = world;
  if (world.stuck) {
    ball.x = world.paddleX - BALL / 2;
    ball.y = PADDLE_Y - BALL;
    return;
  }
  world.stall += h;

  let nx = ball.x + ball.vx * h;
  if (nx < 0) {
    nx = 0;
    ball.vx = Math.abs(ball.vx);
  } else if (nx > W - BALL) {
    nx = W - BALL;
    ball.vx = -Math.abs(ball.vx);
  }
  const side = touched(world, nx, ball.y);
  if (side) {
    ball.vx = -ball.vx;
    hit(world, side, result);
  } else {
    ball.x = nx;
  }

  let ny = ball.y + ball.vy * h;
  if (ny < 0) {
    ny = 0;
    ball.vy = Math.abs(ball.vy);
  }
  const above = touched(world, ball.x, ny);
  if (above) {
    ball.vy = -ball.vy;
    hit(world, above, result);
  } else {
    ball.y = ny;
  }

  if (ball.vy > 0) {
    const bottom = ball.y + BALL;
    const offset = (ball.x + BALL / 2 - world.paddleX) / (PADDLE_W / 2 + BALL / 2);
    if (bottom >= PADDLE_Y && bottom <= PADDLE_Y + PADDLE_H + 3 && Math.abs(offset) <= 1) {
      // Where the ball lands on the paddle decides the angle it leaves at.
      const angle = offset * MAX_ANGLE;
      ball.vx = world.speed * Math.sin(angle);
      ball.vy = -world.speed * Math.cos(angle);
      ball.y = PADDLE_Y - BALL;
      world.stall = 0;
    } else if (ball.y > H) {
      result.lost = true;
      world.stuck = true;
    }
  }
}

/** Advances the ball by `dt` seconds. The paddle is moved by the caller. */
export function step(world: World, dt: number): StepResult {
  const result: StepResult = { destroyed: 0, lost: false };
  const parts = Math.max(1, Math.ceil((dt * world.speed) / 2));
  for (let i = 0; i < parts && !result.lost; i += 1) tick(world, dt / parts, result);
  return result;
}
