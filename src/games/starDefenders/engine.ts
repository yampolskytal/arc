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

export const BOSS_W = 44;
export const BOSS_H = 20;
export type FormationKind = "basic" | "zigzag" | "gunner" | "fast" | "armor";
export interface Shot {
  vx?: number;
  x: number;
  y: number;
}

export interface Shield {
  x: number;
  cells: boolean[];
}

export interface State {
  impacts?: number;
  phase: "playing" | "over";
  wave: number;
  lives: number;
  score: number;
  player: { x: number; cooldown: number; invuln: number };
  bullets: Shot[];
  bombs: Shot[];
  /** Row-major: index = row * COLS + col. */
  alive: boolean[];
  initialCount: number;
  fleet: { kind: FormationKind; hp: number; flash: number }[];
  elapsed: number;
  boss: { x: number; y: number; hp: number; max: number; volley: number; flash: number } | null;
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
  state.elapsed = 0;
  state.blasts = [];
  const max = 12 + Math.min(16, Math.floor(wave / 5 - 1) * 3);
  state.boss =
    wave % 5 === 0 ? { x: (W - BOSS_W) / 2, y: 32, hp: max, max, volley: 0, flash: 0 } : null;
  const count = state.boss ? 0 : COLS * (ROWS + (wave >= 6 ? 1 : 0));
  state.alive = Array.from(
    { length: count },
    (_, i) => wave > 1 || (i % COLS !== 1 && i % COLS !== 6),
  );
  state.initialCount = aliveCount(state);
  state.fleet = state.alive.map((_, i) => {
    const row = Math.floor(i / COLS);
    let kind: FormationKind = "basic";
    if (wave >= 4 && row === 0 && i % 2 === 0) kind = "armor";
    else if (wave >= 3 && row === 2) kind = "fast";
    else if (wave >= 2 && row === 1) kind = "zigzag";
    else if (wave >= 2 && row === count / COLS - 1) kind = "gunner";
    return { kind, hp: kind === "armor" ? 3 : 1, flash: 0 };
  });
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
    initialCount: 0,
    fleet: [],
    elapsed: 0,
    boss: null,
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
  const base = Math.max(0.3, 0.5 - (state.wave - 1) * 0.05);
  return 0.035 + (base - 0.035) * (aliveCount(state) / state.initialCount);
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

// Use the very same offsets for drawing, hit testing and projectile origins.
export function position(state: State, i: number) {
  const kind = state.fleet[i]?.kind;
  const t = state.elapsed;
  const shift = kind === "fast" ? Math.sin(t * 7) * 4 : kind === "zigzag" ? Math.sin(t * 3) * 4 : 0;
  return {
    x: state.fx + (i % COLS) * PITCH_X + Math.round(shift),
    y: state.fy + Math.floor(i / COLS) * PITCH_Y,
  };
}

function invaderAt(state: State, x: number, y: number) {
  const row = Math.floor((y - state.fy) / PITCH_Y);
  if (row < 0 || y - state.fy - row * PITCH_Y >= INV_H) return -1;
  for (let i = row * COLS; i < (row + 1) * COLS; i++) {
    if (!state.alive[i]) continue;
    const left = position(state, i).x;
    if (x >= left && x < left + INV_W) return i;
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

  const bottom = state.fy + Math.floor(state.alive.lastIndexOf(true) / COLS) * PITCH_Y + INV_H;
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

function dropBomb(state: State, rng: () => number) {
  const target = state.player.x + PLAYER_W / 2;
  const speed = Math.min(130, 64 + state.wave * 6);
  const boss = state.boss;
  if (boss) {
    const x = boss.x + BOSS_W / 2,
      y = boss.y + BOSS_H;
    if (boss.volley++ % 2 === 0) {
      for (const vx of [-34, 0, 34]) state.bombs.push({ x, y, vx });
    } else {
      for (const offset of [-14, 14])
        state.bombs.push({ x: x + offset, y, vx: ((target - x) * speed) / (PLAYER_Y - y) });
    }
    return;
  }
  const front: number[] = [];
  for (let col = 0; col < COLS; col++) {
    for (let i = state.alive.length - COLS + col; i >= 0; i -= COLS) {
      if (state.alive[i]) {
        front.push(i);
        break;
      }
    }
  }
  const i = front[Math.floor(rng() * front.length)];
  if (i === undefined) return;
  const pos = position(state, i);
  const x = pos.x + INV_W / 2,
    y = pos.y + INV_H;
  if (PLAYER_Y - y < speed * 0.46) return;
  const aim = ((target - x) * speed) / (PLAYER_Y - y);
  state.bombs.push({
    x,
    y,
    vx: state.fleet[i]?.kind === "gunner" ? Math.max(-80, Math.min(80, aim)) : 0,
  });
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

  state.elapsed += dt;
  const boss = state.boss;
  if (boss) {
    boss.x = (W - BOSS_W) / 2 + Math.sin(state.elapsed * 1.25) * 54;
    boss.y = 32 + Math.sin(state.elapsed * 2) * 8;
    boss.flash = Math.max(0, boss.flash - dt);
  }
  for (const ship of state.fleet) if (ship.flash > 0) ship.flash = Math.max(0, ship.flash - dt);

  // Player shots fly up.
  state.bullets = state.bullets.filter((shot) => {
    shot.y -= BULLET_SPEED * dt;
    if (shot.y < -4) return false;
    if (
      boss &&
      boss.hp > 0 &&
      shot.x >= boss.x &&
      shot.x < boss.x + BOSS_W &&
      shot.y >= boss.y &&
      shot.y < boss.y + BOSS_H
    ) {
      boss.hp--;
      state.impacts = (state.impacts ?? 0) + 1;
      boss.flash = 0.1;
      if (!boss.hp) state.score += 500 + state.wave * 50;
      return false;
    }
    const hit = invaderAt(state, shot.x, shot.y);
    if (hit >= 0) {
      const ship = state.fleet[hit]!;
      ship.flash = 0.1;
      state.impacts = (state.impacts ?? 0) + 1;
      if (--ship.hp > 0) return false;
      state.alive[hit] = false;
      state.score += rowPoints(Math.floor(hit / COLS));
      state.blasts.push({
        ...position(state, hit),
        age: 0,
      });
      return false;
    }
    const { ufo } = state;
    if (
      ufo &&
      shot.x >= ufo.x &&
      shot.x < ufo.x + UFO_W &&
      shot.y >= UFO_Y &&
      shot.y < UFO_Y + UFO_H
    ) {
      state.score += UFO_POINTS;
      state.blasts.push({ x: ufo.x + 2, y: UFO_Y, age: 0 });
      state.ufo = null;
      return false;
    }
    return !chipShield(state, shot.x, shot.y);
  });

  if ((boss && !boss.hp) || (!boss && !state.alive.includes(true))) {
    startWave(state, state.wave + 1);
    if (boss)
      for (const dx of [0, 14, 28]) state.blasts.push({ x: boss.x + dx, y: boss.y + 5, age: 0 });
    return;
  }

  // Invader bombs fall.
  const bombSpeed = Math.min(130, 64 + state.wave * 6);
  let struck = false;
  state.bombs = state.bombs.filter((bomb) => {
    bomb.x += (bomb.vx ?? 0) * dt;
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
  if (!boss && state.stepTimer <= 0) {
    marchInvaders(state);
    if (state.phase === "over") return;
    state.stepTimer += stepInterval(state);
  }

  state.bombTimer -= dt;
  if (state.bombTimer <= 0) {
    if (state.bombs.length < (boss ? 4 : Math.min(6, 2 + state.wave))) dropBomb(state, rng);
    state.bombTimer = boss
      ? Math.max(0.85, 1.35 - state.wave * 0.02)
      : Math.max(0.5, 1.18 - state.wave * 0.08) * (0.8 + rng() * 0.4);
  }

  if (boss) {
    state.ufoTimer = 14;
  } else if (state.ufo) {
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
}

/** Advances the game by `dt` seconds. `rng` returns numbers in [0, 1). */
export function step(state: State, dt: number, input: Input, rng: () => number): void {
  const parts = Math.max(1, Math.ceil(dt * 90));
  for (let i = 0; i < parts && state.phase === "playing"; i += 1) {
    tick(state, dt / parts, input, rng);
  }
}
