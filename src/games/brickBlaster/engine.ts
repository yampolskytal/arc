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

export const durations = { wide: 12, slow: 8, laser: 10, fire: 8 };
export type Power = keyof typeof durations | "multi" | "life";
export const MAX_LIVES = 5;
type Point = { x: number; y: number };
type Ball = Point & { vx: number; vy: number; color: BlockColor; stall: number };

export interface World {
  extra: Ball[];
  drops: (Point & { kind: Power })[];
  lasers: Point[];
  effects: typeof durations;
  cooldown: number;
  notice: string;
  noticeTime: number;
  rng: () => number;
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
  nudge: 1 | -1;
  ball: Ball;
}

export interface StepResult {
  bounce?: "wall" | "paddle";
  caught?: Power;
  lives: number;
  destroyed: number;
  /** The ball fell past the paddle. */
  lost: boolean;
}

function isBrick(ch: string): ch is BlockColor {
  return ch === "c" || ch === "p" || ch === "y" || ch === "v";
}

export function clampPaddle(x: number, width = PADDLE_W): number {
  return Math.max(width / 2, Math.min(W - width / 2, x));
}

export function createWorld(level: Level, speed = 1, rng = Math.random): World {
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
    extra: [],
    drops: [],
    lasers: [],
    effects: { wide: 0, slow: 0, laser: 0, fire: 0 },
    cooldown: 0,
    notice: "",
    noticeTime: 0,
    rng,
    nudge: 1,
    ball: { stall: 0, x: W / 2 - BALL / 2, y: PADDLE_Y - BALL, vx: 0, vy: 0, color: level.color },
  };
}

/** Sends the ball up off the paddle. */
export function launch(world: World): void {
  if (!world.stuck) return;
  world.stuck = false;
  world.ball.stall = 0;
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
      const dist = ((c + 0.5) * BRICK_W - cx) ** 2 + (TOP + (r + 0.5) * BRICK_H - cy) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = { c, r, ch };
      }
    }
  }
  return best;
}

export function paddleWidth(w: World) {
  return w.effects.wide > 0 ? 48 : PADDLE_W;
}

export function rollPower(rng: () => number): Power | null {
  if (rng() >= 0.14) return null;
  const n = rng();
  return n < 0.3
    ? "wide"
    : n < 0.55
      ? "slow"
      : n < 0.72
        ? "laser"
        : n < 0.85
          ? "multi"
          : n < 0.95
            ? "fire"
            : "life";
}

function destroy(w: World, c: number, r: number, result: StepResult) {
  w.cells[r * w.cols + c] = ".";
  w.remaining--;
  result.destroyed++;
  const kind = rollPower(w.rng);
  if (kind && w.drops.length < 3)
    w.drops.push({ kind, x: (c + 0.5) * BRICK_W, y: TOP + (r + 0.5) * BRICK_H });
}

export function fireLaser(w: World) {
  if (w.effects.laser <= 0 || w.cooldown > 0 || w.stuck) return;
  w.cooldown = 0.25;
  w.lasers.push({ x: w.paddleX, y: PADDLE_Y - 4 });
}

const names = {
  multi: "MULTIBALL",
  wide: "WIDE PADDLE",
  laser: "LASER",
  fire: "FIREBALL",
  life: "EXTRA LIFE",
  slow: "SLOW MOTION",
};
function collect(w: World, kind: Power, result: StepResult) {
  result.caught = kind;
  w.notice = names[kind] + "!";
  w.noticeTime = 1;
  if (kind === "life") result.lives++;
  else if (kind === "multi") {
    const b = w.ball;
    for (const dir of [-1, 1]) {
      if (w.extra.length >= 2) break;
      w.extra.push({ ...b, vx: w.speed * 0.6 * dir, vy: -w.speed * 0.8, stall: 0 });
    }
  } else {
    w.effects[kind] = durations[kind];
    w.paddleX = clampPaddle(w.paddleX, paddleWidth(w));
  }
}

function updatePowers(w: World, dt: number, result: StepResult) {
  for (const key of Object.keys(durations) as (keyof typeof durations)[]) {
    w.effects[key] = Math.max(0, w.effects[key] - dt);
  }
  w.noticeTime = Math.max(0, w.noticeTime - dt);
  w.cooldown = Math.max(0, w.cooldown - dt);
  w.drops = w.drops.filter((drop) => {
    drop.y += dt * 56;
    if (
      drop.y + 4 >= PADDLE_Y &&
      drop.y - 4 <= PADDLE_Y + PADDLE_H &&
      Math.abs(drop.x - w.paddleX) <= paddleWidth(w) / 2 + 4
    ) {
      collect(w, drop.kind, result);
      return false;
    }
    return drop.y < H + 4;
  });
  w.lasers = w.lasers.filter((beam) => {
    beam.y -= 300 * dt;
    const c = Math.floor(beam.x / BRICK_W),
      r = Math.floor((beam.y - TOP) / BRICK_H);
    const ch = cellAt(w, c, r);
    if (isBrick(ch)) destroy(w, c, r, result);
    return ch === "." && beam.y > 0;
  });
}

function hit(
  world: World,
  ball: Ball,
  cell: { c: number; r: number; ch: string },
  result: StepResult,
): void {
  const { ch } = cell;
  if (isBrick(ch)) {
    if (ch === ball.color || world.effects.fire > 0) {
      destroy(world, cell.c, cell.r, result);
      ball.stall = 0;
    }
  } else if (ch !== "#") ball.color = ch.toLowerCase() as BlockColor;

  // A ball stuck in a loop gets knocked onto a new path.
  if (ball.stall > 10) {
    const turn = 0.35 * world.nudge;
    const vx = ball.vx * Math.cos(turn) - ball.vy * Math.sin(turn);
    let vy = ball.vx * Math.sin(turn) + ball.vy * Math.cos(turn);
    if (Math.abs(vy) < world.speed * 0.35) vy = (vy < 0 ? -1 : 1) * world.speed * 0.5;
    ball.vy = vy;
    ball.vx = (vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, world.speed ** 2 - vy ** 2));
    world.nudge = world.nudge === 1 ? -1 : 1;
    ball.stall = 6;
  }
}

function tick(world: World, ball: Ball, h: number, result: StepResult) {
  ball.stall += h;

  let nx = ball.x + ball.vx * h;
  if (nx < 0) {
    nx = 0;
    result.bounce ??= "wall";
    ball.vx = Math.abs(ball.vx);
  } else if (nx > W - BALL) {
    nx = W - BALL;
    result.bounce ??= "wall";
    ball.vx = -Math.abs(ball.vx);
  }
  const side = touched(world, nx, ball.y);
  if (side) {
    if (world.effects.fire > 0 && isBrick(side.ch)) ball.x = nx;
    else ball.vx = -ball.vx;
    hit(world, ball, side, result);
  } else {
    ball.x = nx;
  }

  let ny = ball.y + ball.vy * h;
  if (ny < 0) {
    ny = 0;
    result.bounce ??= "wall";
    ball.vy = Math.abs(ball.vy);
  }
  const above = touched(world, ball.x, ny);
  if (above) {
    if (world.effects.fire > 0 && isBrick(above.ch)) ball.y = ny;
    else ball.vy = -ball.vy;
    hit(world, ball, above, result);
  } else {
    ball.y = ny;
  }

  if (ball.vy > 0) {
    const bottom = ball.y + BALL;
    const offset = (ball.x + BALL / 2 - world.paddleX) / (paddleWidth(world) / 2 + BALL / 2);
    if (bottom >= PADDLE_Y && bottom <= PADDLE_Y + PADDLE_H + 3 && Math.abs(offset) <= 1) {
      // Where the ball lands on the paddle decides the angle it leaves at.
      result.bounce = "paddle";
      const angle = offset * MAX_ANGLE;
      ball.vx = world.speed * Math.sin(angle);
      ball.vy = -world.speed * Math.cos(angle);
      ball.y = PADDLE_Y - BALL;
      ball.stall = 0;
    }
  }
}

export function step(world: World, dt: number): StepResult {
  const result: StepResult = { destroyed: 0, lost: false, lives: 0 };
  if (world.stuck) {
    world.ball.x = world.paddleX - BALL / 2;
    world.ball.y = PADDLE_Y - BALL;
    return result;
  }
  const parts = Math.max(1, Math.ceil(dt * 150));
  const h = dt / parts;
  const hadBricks = world.remaining > 0;
  for (let i = 0; i < parts; i++) {
    updatePowers(world, h, result);
    const motion = world.effects.slow > 0 ? h * 0.65 : h;
    tick(world, world.ball, motion, result);
    for (const ball of world.extra) tick(world, ball, motion, result);
    if (hadBricks && !world.remaining) break;
    world.extra = world.extra.filter((b) => b.y <= H);
    if (world.ball.y > H) {
      const replacement = world.extra.shift();
      if (replacement) world.ball = replacement;
      else {
        result.lost = true;
        world.stuck = true;
        world.drops = [];
        world.lasers = [];
        break;
      }
    }
  }
  return result;
}
