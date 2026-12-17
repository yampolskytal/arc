/** Playfield size in game pixels. */
export const W = 180;
export const H = 240;

export const COLS = 8;
export const ROWS = 5;
export const PITCH_X = 16;
export const PITCH_Y = 14;
export const INV_W = 12;
export const INV_H = 8;

export const PLAYER_W = 13;
export const PLAYER_H = 8;
export const PLAYER_Y = H - 16;
export const START_LIVES = 3;

export const SHIELD_COLS = 11;
export const SHIELD_ROWS = 7;
export const SHIELD_CELL = 2;
export const SHIELD_Y = 196;
const SHIELD_XS = [25, 79, 133] as const;
const SHIELD_SHAPE = [
  "..xxxxxxx..",
  ".xxxxxxxxx.",
  "xxxxxxxxxxx",
  "xxxxxxxxxxx",
  "xxxxxxxxxxx",
  "xxx.....xxx",
  "xx.......xx",
] as const;

export const UFO_W = 16;
export const UFO_H = 7;
export const UFO_Y = 12;
export const UFO_POINTS = 100;

const PLAYER_SPEED = 100;
const BULLET_SPEED = 200;
const FIRE_COOLDOWN = 0.45;
const STEP_X = 3;
const DROP_Y = 7;
const EDGE = 4;

/** Top row is worth the most, like the arcade original. */
export function rowPoints(row: number): number {
  if (row === 0) return 30;
  return row <= 2 ? 20 : 10;
}

export interface Shot {
  x: number;
  y: number;
}

export interface Shield {
  x: number;
  cells: boolean[];
}

export interface State {
  phase: "playing" | "over";
  wave: number;
  lives: number;
  score: number;
  player: { x: number; cooldown: number; invuln: number };
  bullets: Shot[];
  bombs: Shot[];
  /** Row-major: index = row * COLS + col. */
  alive: boolean[];
  /** Top-left corner of the invader formation. */
  fx: number;
  fy: number;
  dir: 1 | -1;
  stepTimer: number;
  frame: 0 | 1;
  bombTimer: number;
  shields: Shield[];
  ufo: { x: number; dir: 1 | -1 } | null;
  ufoTimer: number;
  blasts: { x: number; y: number; age: number }[];
}

export interface Input {
  move: number;
  fire: boolean;
}

function newShields(): Shield[] {
  return SHIELD_XS.map((x) => ({
    x,
    cells: SHIELD_SHAPE.flatMap((row) => row.split("").map((ch) => ch === "x")),
  }));
}

function startWave(state: State, wave: number): void {
  state.wave = wave;
  state.alive = Array.from({ length: COLS * ROWS }, () => true);
  state.fx = 10;
  state.fy = 26 + Math.min(wave - 1, 4) * 8;
  state.dir = 1;
  state.stepTimer = 0.6;
  state.frame = 0;
  state.bombTimer = 1.2;
  state.bullets = [];
  state.bombs = [];
  state.shields = newShields();
  state.ufo = null;
  state.ufoTimer = 14;
}

/** `wave` lets the player start on a later, harder wave. */
export function createState(wave = 1): State {
  const state: State = {
    phase: "playing",
    wave: 1,
    lives: START_LIVES,
    score: 0,
    player: { x: (W - PLAYER_W) / 2, cooldown: 0, invuln: 0 },
    bullets: [],
    bombs: [],
    alive: [],
    fx: 0,
    fy: 0,
    dir: 1,
    stepTimer: 0,
    frame: 0,
    bombTimer: 0,
    shields: [],
    ufo: null,
    ufoTimer: 0,
    blasts: [],
  };
  startWave(state, wave);
  return state;
}

export function aliveCount(state: State): number {
  return state.alive.reduce((n, a) => n + (a ? 1 : 0), 0);
}

/** Invaders speed up as their numbers thin out and with every wave. */
function stepInterval(state: State): number {
  const base = Math.max(0.12, 0.5 - (state.wave - 1) * 0.05);
  return 0.035 + (base - 0.035) * (aliveCount(state) / (COLS * ROWS));
}

/** Removes the shield brick at a point; true when there was one. */
function chipShield(state: State, x: number, y: number): boolean {
  const row = Math.floor((y - SHIELD_Y) / SHIELD_CELL);
  if (row < 0 || row >= SHIELD_ROWS) return false;
  for (const shield of state.shields) {
    const col = Math.floor((x - shield.x) / SHIELD_CELL);
    if (col < 0 || col >= SHIELD_COLS) continue;
    const i = row * SHIELD_COLS + col;
    if (shield.cells[i]) {
      shield.cells[i] = false;
      return true;
    }
  }
  return false;
}

function invaderAt(state: State, x: number, y: number): number {
  const col = Math.floor((x - state.fx) / PITCH_X);
  const row = Math.floor((y - state.fy) / PITCH_Y);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return -1;
  if (x - state.fx - col * PITCH_X >= INV_W || y - state.fy - row * PITCH_Y >= INV_H) return -1;
  const i = row * COLS + col;
  return state.alive[i] ? i : -1;
}

function lowestRow(state: State): number {
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    for (let col = 0; col < COLS; col += 1) if (state.alive[row * COLS + col]) return row;
  }
  return -1;
}

function marchInvaders(state: State): void {
  let left = COLS;
  let right = -1;
  state.alive.forEach((a, i) => {
    if (!a) return;
    left = Math.min(left, i % COLS);
    right = Math.max(right, i % COLS);
  });
  if (right < 0) return;

  const nx = state.fx + state.dir * STEP_X;
  if (nx + left * PITCH_X < EDGE || nx + right * PITCH_X + INV_W > W - EDGE) {
    state.fy += DROP_Y;
    state.dir = state.dir === 1 ? -1 : 1;
  } else {
    state.fx = nx;
  }
  state.frame = state.frame === 0 ? 1 : 0;

  const bottom = state.fy + lowestRow(state) * PITCH_Y + INV_H;
  if (bottom >= PLAYER_Y) {
    // The invaders have landed.
    state.phase = "over";
    return;
  }
  if (bottom > SHIELD_Y) {
    // Invaders trample the shields.
    for (const shield of state.shields) {
      shield.cells.forEach((on, i) => {
        if (!on) return;
        const x = shield.x + (i % SHIELD_COLS) * SHIELD_CELL;
        const y = SHIELD_Y + Math.floor(i / SHIELD_COLS) * SHIELD_CELL;
        if (invaderAt(state, x, y) >= 0) shield.cells[i] = false;
      });
    }
  }
}

function dropBomb(state: State, rng: () => number): void {
  const columns: number[] = [];
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) {
      if (state.alive[row * COLS + col]) {
        columns.push(col);
        break;
      }
    }
  }
  const col = columns[Math.floor(rng() * columns.length)];
  if (col === undefined) return;
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (state.alive[row * COLS + col]) {
      state.bombs.push({
        x: state.fx + col * PITCH_X + INV_W / 2,
        y: state.fy + row * PITCH_Y + INV_H,
      });
      return;
    }
  }
}

function tick(state: State, dt: number, input: Input, rng: () => number): void {
  const { player } = state;
  player.x = Math.max(2, Math.min(W - PLAYER_W - 2, player.x + input.move * PLAYER_SPEED * dt));
  player.cooldown -= dt;
  player.invuln = Math.max(0, player.invuln - dt);
  if (input.fire && player.cooldown <= 0) {
    state.bullets.push({ x: player.x + (PLAYER_W - 1) / 2, y: PLAYER_Y - 4 });
    player.cooldown = FIRE_COOLDOWN;
  }

  // Player shots fly up.
  state.bullets = state.bullets.filter((shot) => {
    shot.y -= BULLET_SPEED * dt;
    if (shot.y < -4) return false;
    const hit = invaderAt(state, shot.x, shot.y);
    if (hit >= 0) {
      state.alive[hit] = false;
      state.score += rowPoints(Math.floor(hit / COLS));
      state.blasts.push({
        x: state.fx + (hit % COLS) * PITCH_X,
        y: state.fy + Math.floor(hit / COLS) * PITCH_Y,
        age: 0,
      });
      return false;
    }
    const { ufo } = state;
    if (ufo && shot.x >= ufo.x && shot.x < ufo.x + UFO_W && shot.y >= UFO_Y && shot.y < UFO_Y + UFO_H) {
      state.score += UFO_POINTS;
      state.blasts.push({ x: ufo.x + 2, y: UFO_Y, age: 0 });
      state.ufo = null;
      return false;
    }
    return !chipShield(state, shot.x, shot.y);
  });

  // Invader bombs fall.
  const bombSpeed = Math.min(130, 64 + state.wave * 6);
  let struck = false;
  state.bombs = state.bombs.filter((bomb) => {
    bomb.y += bombSpeed * dt;
    if (bomb.y > H) return false;
    if (chipShield(state, bomb.x, bomb.y + 3)) return false;
    if (
      player.invuln <= 0 &&
      bomb.x >= player.x &&
      bomb.x < player.x + PLAYER_W &&
      bomb.y + 3 >= PLAYER_Y &&
      bomb.y < PLAYER_Y + PLAYER_H
    ) {
      struck = true;
      return false;
    }
    return true;
  });
  if (struck) {
    state.lives -= 1;
    state.bombs = [];
    state.blasts.push({ x: player.x, y: PLAYER_Y, age: 0 });
    player.invuln = 1.6;
    if (state.lives <= 0) {
      state.phase = "over";
      return;
    }
  }

  state.stepTimer -= dt;
  if (state.stepTimer <= 0) {
    marchInvaders(state);
    if (state.phase === "over") return;
    state.stepTimer += stepInterval(state);
  }

  state.bombTimer -= dt;
  if (state.bombTimer <= 0) {
    if (state.bombs.length < 2 + state.wave) dropBomb(state, rng);
    state.bombTimer = Math.max(0.35, 1.15 - state.wave * 0.1) * (0.5 + rng());
  }

  if (state.ufo) {
    state.ufo.x += state.ufo.dir * 38 * dt;
    if (state.ufo.x < -UFO_W || state.ufo.x > W) state.ufo = null;
  } else {
    state.ufoTimer -= dt;
    if (state.ufoTimer <= 0) {
      const dir = rng() < 0.5 ? 1 : -1;
      state.ufo = { x: dir === 1 ? -UFO_W : W, dir };
      state.ufoTimer = 14 + rng() * 10;
    }
  }

  state.blasts = state.blasts.filter((blast) => {
    blast.age += dt;
    return blast.age < 0.25;
  });

  if (aliveCount(state) === 0) startWave(state, state.wave + 1);
}

/** Advances the game by `dt` seconds. `rng` returns numbers in [0, 1). */
export function step(state: State, dt: number, input: Input, rng: () => number): void {
  const parts = Math.max(1, Math.ceil(dt * 90));
  for (let i = 0; i < parts && state.phase === "playing"; i += 1) {
    tick(state, dt / parts, input, rng);
  }
}
