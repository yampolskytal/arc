/** Playfield in game pixels. `y` grows downwards; things stand with their feet on `y`. */
export const W = 176;
export const H = 240;
export const GIRDER_H = 6;
export const START_LIVES = 3;
export const START_BONUS = 3000;
export const JUMP_POINTS = 100;
/** Kong stands at the left of the top girder; the player cannot walk into him. */
export const KONG_EDGE = 36;

const SEG = 16;
const WALK = 44;
const CLIMB = 34;
const JUMP_V = 96;
const GRAVITY = 360;
const GRAB = 5;

export interface Floor {
  /** Left and right ends, and the height of the girder at each. */
  xa: number;
  xb: number;
  ya: number;
  yb: number;
  /** Which way barrels roll on it. */
  roll: 1 | -1;
}

/** Bottom to top. Each girder slopes down towards its open end, where barrels drop off. */
export const FLOORS: readonly Floor[] = [
  { xa: 0, xb: 176, ya: 226, yb: 226, roll: -1 },
  { xa: 0, xb: 160, ya: 189, yb: 195, roll: 1 },
  { xa: 16, xb: 176, ya: 161, yb: 155, roll: -1 },
  { xa: 0, xb: 160, ya: 121, yb: 127, roll: 1 },
  { xa: 16, xb: 176, ya: 93, yb: 87, roll: -1 },
  { xa: 0, xb: 160, ya: 53, yb: 59, roll: 1 },
  // The little platform at the very top: reaching it clears the level.
  { xa: 72, xb: 120, ya: 26, yb: 26, roll: 1 },
];
export const GOAL_FLOOR = FLOORS.length - 1;
export const KONG_FLOOR = GOAL_FLOOR - 1;

export interface Ladder {
  x: number;
  /** Floor at its foot; it leads up to `from + 1`. */
  from: number;
}

export const LADDERS: readonly Ladder[] = [
  { x: 136, from: 0 },
  { x: 40, from: 1 },
  { x: 104, from: 1 },
  { x: 72, from: 2 },
  { x: 136, from: 2 },
  { x: 32, from: 3 },
  { x: 104, from: 3 },
  { x: 80, from: 4 },
  { x: 144, from: 4 },
  { x: 96, from: 5 },
];

function floorOf(index: number): Floor {
  const floor = FLOORS[index];
  if (!floor) throw new Error(`No floor ${index}`);
  return floor;
}

/** Height of a girder's top at `x`. Girders are built from flat 16px steps. */
export function surfaceY(index: number, x: number): number {
  const floor = floorOf(index);
  const mid = Math.floor(x / SEG) * SEG + SEG / 2;
  const t = Math.max(0, Math.min(1, (mid - floor.xa) / (floor.xb - floor.xa)));
  return Math.round(floor.ya + (floor.yb - floor.ya) * t);
}

export type Phase = "playing" | "dying" | "clear" | "over";

export interface Player {
  x: number;
  y: number;
  floor: number;
  mode: "walk" | "jump" | "climb";
  /** Index into LADDERS while climbing. */
  ladder: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  /** Distance moved, for the walk animation. */
  walked: number;
}

export interface Barrel {
  x: number;
  y: number;
  floor: number;
  mode: "roll" | "fall" | "ladder";
  vy: number;
  /** Already counted as jumped over. */
  scored: boolean;
}

export interface State {
  level: number;
  lives: number;
  score: number;
  /** Paid out on reaching the top; ticks down while you climb. */
  bonus: number;
  bonusClock: number;
  phase: Phase;
  wait: number;
  /** Seconds until Kong throws the next barrel. */
  spawn: number;
  player: Player;
  barrels: Barrel[];
}

export interface Input {
  /** -1 left, 1 right. */
  move: number;
  /** 1 up, -1 down. */
  climb: number;
  jump: boolean;
}

function startPlayer(): Player {
  return {
    x: 20,
    y: surfaceY(0, 20),
    floor: 0,
    mode: "walk",
    ladder: -1,
    vx: 0,
    vy: 0,
    face: 1,
    walked: 0,
  };
}

/** `level` lets the player start on a later, harder level. */
export function createState(level = 1): State {
  return {
    level,
    lives: START_LIVES,
    score: 0,
    bonus: START_BONUS,
    bonusClock: 0,
    phase: "playing",
    wait: 0,
    spawn: 1,
    player: startPlayer(),
    barrels: [],
  };
}

export function barrelSpeed(level: number): number {
  return Math.min(88, 42 + (level - 1) * 6);
}

function throwEvery(level: number): number {
  return Math.max(1.3, 3.4 - (level - 1) * 0.3);
}

function clampToFloor(player: Player): void {
  const floor = floorOf(player.floor);
  const left = player.floor === KONG_FLOOR ? KONG_EDGE : floor.xa + 4;
  player.x = Math.max(left, Math.min(floor.xb - 4, player.x));
}

function movePlayer(state: State, dt: number, input: Input): void {
  const p = state.player;
  if (input.move !== 0 && p.mode !== "climb") p.face = input.move > 0 ? 1 : -1;

  if (p.mode === "walk") {
    if (input.climb !== 0) {
      const index = LADDERS.findIndex(
        (l) => Math.abs(l.x - p.x) <= GRAB && (input.climb > 0 ? l.from : l.from + 1) === p.floor,
      );
      const ladder = LADDERS[index];
      if (ladder) {
        p.mode = "climb";
        p.ladder = index;
        p.x = ladder.x;
        return;
      }
    }
    if (input.jump) {
      p.mode = "jump";
      p.vx = input.move * WALK;
      p.vy = -JUMP_V;
      return;
    }
    p.x += input.move * WALK * dt;
    p.walked += Math.abs(input.move) * WALK * dt;
    clampToFloor(p);
    p.y = surfaceY(p.floor, p.x);
  } else if (p.mode === "jump") {
    p.x += p.vx * dt;
    clampToFloor(p);
    p.vy += GRAVITY * dt;
    p.y += p.vy * dt;
    const ground = surfaceY(p.floor, p.x);
    if (p.vy > 0 && p.y >= ground) {
      p.y = ground;
      p.mode = "walk";
    }
  } else {
    const ladder = LADDERS[p.ladder];
    if (!ladder) {
      p.mode = "walk";
      return;
    }
    const top = surfaceY(ladder.from + 1, ladder.x);
    const bottom = surfaceY(ladder.from, ladder.x);
    p.y -= input.climb * CLIMB * dt;
    p.walked += Math.abs(input.climb) * CLIMB * dt;
    if (p.y <= top) {
      p.y = top;
      p.floor = ladder.from + 1;
      p.mode = "walk";
    } else if (p.y >= bottom) {
      p.y = bottom;
      p.floor = ladder.from;
      p.mode = "walk";
    }
  }
}

function moveBarrel(b: Barrel, dt: number, speed: number, rng: () => number): boolean {
  if (b.mode === "roll") {
    const floor = floorOf(b.floor);
    const before = b.x;
    b.x += floor.roll * speed * dt;
    // Sometimes a barrel takes a ladder down instead of rolling to the end.
    for (const ladder of LADDERS) {
      if (ladder.from + 1 !== b.floor) continue;
      const crossed = (before - ladder.x) * (b.x - ladder.x) <= 0 && before !== ladder.x;
      if (crossed && rng() < 0.25) {
        b.mode = "ladder";
        b.x = ladder.x;
        b.floor = ladder.from;
        return true;
      }
    }
    if (b.floor === 0) {
      if (b.x < -6) return false;
    } else if (b.x > floor.xb + 2 || b.x < floor.xa - 2) {
      b.mode = "fall";
      b.floor -= 1;
      b.vy = 0;
      return true;
    }
    b.y = surfaceY(b.floor, b.x);
  } else {
    if (b.mode === "fall") {
      b.vy += 300 * dt;
      b.y += b.vy * dt;
      b.x = Math.max(4, Math.min(W - 4, b.x));
    } else {
      b.y += speed * 0.8 * dt;
    }
    const ground = surfaceY(b.floor, b.x);
    if (b.y >= ground) {
      b.y = ground;
      b.mode = "roll";
    }
  }
  return true;
}

function hits(p: Player, b: Barrel): boolean {
  return Math.abs(p.x - b.x) < 6 && p.y - 11 < b.y && p.y - 1 > b.y - 6;
}

/** Advances the game by `dt` seconds. */
export function step(state: State, dt: number, input: Input, rng: () => number): void {
  if (state.phase === "over") return;
  if (state.phase === "dying") {
    state.wait -= dt;
    if (state.wait <= 0) {
      if (state.lives <= 0) {
        state.phase = "over";
      } else {
        state.player = startPlayer();
        state.barrels = [];
        state.spawn = 1;
        state.phase = "playing";
      }
    }
    return;
  }
  if (state.phase === "clear") {
    state.wait -= dt;
    if (state.wait <= 0) {
      state.level += 1;
      state.player = startPlayer();
      state.barrels = [];
      state.spawn = 1;
      state.bonus = START_BONUS;
      state.bonusClock = 0;
      state.phase = "playing";
    }
    return;
  }

  state.bonusClock += dt;
  while (state.bonusClock >= 2) {
    state.bonusClock -= 2;
    state.bonus = Math.max(0, state.bonus - 100);
  }

  movePlayer(state, dt, input);
  const p = state.player;
  if (p.floor === GOAL_FLOOR) {
    state.score += state.bonus;
    state.phase = "clear";
    state.wait = 1.8;
    return;
  }

  state.spawn -= dt;
  if (state.spawn <= 0) {
    state.spawn = throwEvery(state.level) * (0.7 + rng() * 0.6);
    state.barrels.push({
      x: 30,
      y: surfaceY(KONG_FLOOR, 30),
      floor: KONG_FLOOR,
      mode: "roll",
      vy: 0,
      scored: false,
    });
  }

  const speed = barrelSpeed(state.level);
  state.barrels = state.barrels.filter((b) => moveBarrel(b, dt, speed, rng));

  for (const b of state.barrels) {
    if (hits(p, b)) {
      state.lives -= 1;
      state.phase = "dying";
      state.wait = 1.2;
      return;
    }
    if (
      !b.scored &&
      p.mode === "jump" &&
      b.mode === "roll" &&
      b.floor === p.floor &&
      Math.abs(b.x - p.x) < 5 &&
      p.y < b.y - 6
    ) {
      b.scored = true;
      state.score += JUMP_POINTS;
    }
  }
}
