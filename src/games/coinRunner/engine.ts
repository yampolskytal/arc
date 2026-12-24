/** Playfield in game pixels. `y` grows downwards. */
export const W = 220;
export const H = 124;
export const GROUND = 104;
export const RUNNER_X = 26;
export const RUNNER_W = 10;
export const RUNNER_H = 14;
export const COIN_POINTS = 25;
/** Pixels run per point of score. */
export const PIXELS_PER_POINT = 10;

const JUMP_V = 230;
const GRAVITY = 720;
/** Letting go early cuts the jump short. */
const HOP_V = 90;
const BUFFER = 0.12;
const START_SPEED = 95;
const MAX_SPEED = 230;

export interface Obstacle {
  kind: "crater" | "rock" | "satellite";
  x: number;
  /** Top edge. */
  y: number;
  w: number;
  h: number;
}

export interface Coin {
  kind: "star" | "oxygen" | "flag";
  x: number;
  y: number;
}

export interface State {
  phase: "playing" | "over";
  /** Pixels run so far. */
  distance: number;
  /** Active running time, excluding the ready screen. */
  elapsed: number;
  speed: number;
  coins: number;
  score: number;
  runner: { y: number; vy: number; grounded: boolean };
  /** Seconds a jump press is remembered, so pressing just before landing still jumps. */
  buffer: number;
  obstacles: Obstacle[];
  pickups: Coin[];
  /** Pixels until the next obstacle appears. */
  nextIn: number;
}

export interface Input {
  /** Jump was pressed this frame. */
  jump: boolean;
  /** Jump is still held down. */
  held: boolean;
}

export function createState(): State {
  return {
    phase: "playing",
    distance: 0,
    elapsed: 0,
    speed: START_SPEED,
    coins: 0,
    score: 0,
    runner: { y: GROUND, vy: 0, grounded: true },
    buffer: 0,
    obstacles: [],
    pickups: [],
    nextIn: 160,
  };
}

export function speedAt(seconds: number): number {
  return Math.min(MAX_SPEED, START_SPEED + seconds * 2.5);
}

function spawn(state: State, rng: () => number): void {
  const x = W + 8;
  const kinds = ["crater", "rock", "satellite"] as const;
  const kind = kinds[Math.floor(rng() * kinds.length)] ?? "rock";
  const w =
    kind === "crater"
      ? 18 + Math.floor(rng() * 3) * 4
      : kind === "satellite"
        ? 18
        : 8 + Math.floor(rng() * 3) * 5;
  const h = kind === "crater" ? 2 : kind === "satellite" ? 14 : 10 + Math.floor(rng() * 3) * 5;
  state.obstacles.push({ kind, x, y: GROUND - h, w, h: kind === "crater" ? 4 : h });
  const pickup = () => (["star", "oxygen", "flag"] as const)[Math.floor(rng() * 3)] ?? "star";
  if (rng() < 0.6) {
    const mid = x + w / 2;
    state.pickups.push({ kind: pickup(), x: mid - 13, y: GROUND - h - 10 });
    state.pickups.push({ kind: pickup(), x: mid, y: GROUND - h - 15 });
    state.pickups.push({ kind: pickup(), x: mid + 13, y: GROUND - h - 10 });
  }
  // Always leave room to land and jump again.
  state.nextIn = state.speed * (0.95 + rng() * 0.8);
  if (rng() < 0.35) {
    const from = x + 40;
    for (let i = 0; i < 3; i += 1) {
      const cx = from + i * 12;
      if (cx < x + state.nextIn - 30) state.pickups.push({ kind: pickup(), x: cx, y: GROUND - 6 });
    }
  }
}

/** Advances the run by `dt` seconds. */
export function step(state: State, dt: number, input: Input, rng: () => number): void {
  // Keep the 60 Hz jump arc on slow frames. A press is an edge, not a held action.
  const parts = Math.max(1, Math.round(dt * 60));
  for (let i = 0; i < parts && state.phase === "playing"; i += 1) {
    tick(state, dt / parts, i === 0 ? input : { jump: false, held: input.held }, rng);
  }
}

function tick(state: State, dt: number, input: Input, rng: () => number): void {
  const { runner } = state;

  state.buffer = input.jump ? BUFFER : Math.max(0, state.buffer - dt);
  if (runner.grounded && state.buffer > 0) {
    runner.grounded = false;
    runner.vy = -JUMP_V;
    state.buffer = 0;
  }
  if (!runner.grounded) {
    if (!input.held && runner.vy < -HOP_V) runner.vy = -HOP_V;
    runner.vy += GRAVITY * dt;
    runner.y += runner.vy * dt;
    if (runner.y >= GROUND) {
      runner.y = GROUND;
      runner.vy = 0;
      runner.grounded = true;
    }
  }

  const moved = state.speed * dt;
  state.elapsed += dt;
  state.distance += moved;
  state.speed = speedAt(state.elapsed);
  for (const o of state.obstacles) o.x -= moved;
  for (const c of state.pickups) c.x -= moved;
  state.obstacles = state.obstacles.filter((o) => o.x + o.w > -4);
  state.nextIn -= moved;
  if (state.nextIn <= 0) spawn(state, rng);

  // The runner's hit box is a little smaller than the sprite, to be fair.
  const left = RUNNER_X + 2;
  const right = RUNNER_X + RUNNER_W - 2;
  const top = runner.y - RUNNER_H + 2;
  const bottom = runner.y - 1;

  state.pickups = state.pickups.filter((c) => {
    if (c.x < -6) return false;
    const got =
      c.x + 4 > left - 2 && c.x - 4 < right + 2 && c.y + 4 > top - 2 && c.y - 4 < bottom + 2;
    if (got) state.coins += 1;
    return !got;
  });

  state.score = Math.floor(state.distance / PIXELS_PER_POINT) + state.coins * COIN_POINTS;

  for (const o of state.obstacles) {
    if (o.x < right && o.x + o.w > left && o.y < bottom && o.y + o.h > top) {
      state.phase = "over";
      return;
    }
  }
}
