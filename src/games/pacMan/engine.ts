/**
 * `#` wall, `-` ghost door, `G` ghost house, `.` dot, `o` power pellet,
 * `P` Pac-Man's start, space = empty. Row 9 is the tunnel and wraps around.
 */
export const MAZE: readonly string[] = [
  "###################",
  "#........#........#",
  "#o##.###.#.###.##o#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.### # ###.####",
  "   #.#       #.#   ",
  "####.# ##-## #.####",
  "    .  #GGG#  .    ",
  "####.# ##### #.####",
  "   #.#       #.#   ",
  "####.# ##### #.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#o.#.....P.....#.o#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
];

export const COLS = 19;
export const ROWS = 21;
export const START_LIVES = 3;
export const DOT_POINTS = 10;
export const PELLET_POINTS = 50;
/** Each ghost eaten on one power pellet doubles: 200, 400, 800, 1600. */
export const GHOST_POINTS = 200;

const PAC_START = { c: 9, r: 15 };
const GATE = { c: 9, r: 7 };
const HOUSE = { c: 9, r: 9 };
const CORNERS = [
  { c: 17, r: 1 },
  { c: 1, r: 1 },
  { c: 17, r: 19 },
  { c: 1, r: 19 },
] as const;

const PAC_SPEED = 6;
const SCARED_SPEED = 3.5;
const EATEN_SPEED = 11;
const TOUCH = 0.6;

/** Directions: 0 up, 1 left, 2 down, 3 right; -1 standing still. */
export const UP = 0;
export const LEFT = 1;
export const DOWN = 2;
export const RIGHT = 3;

export function dx(dir: number): number {
  return dir === LEFT ? -1 : dir === RIGHT ? 1 : 0;
}
export function dy(dir: number): number {
  return dir === UP ? -1 : dir === DOWN ? 1 : 0;
}
function opposite(dir: number): number {
  return dir < 0 ? -1 : (dir + 2) % 4;
}
function wrap(c: number): number {
  return (c + COLS) % COLS;
}

interface Mover {
  c: number;
  r: number;
  dir: number;
  /** Progress from tile (c, r) towards the next tile, 0..1. */
  t: number;
}

export interface Ghost extends Mover {
  id: number;
  state: "house" | "normal" | "eaten";
  scared: boolean;
  /** Seconds until it leaves the house. */
  release: number;
}

export interface State {
  phase: "playing" | "pause" | "over";
  pause: number;
  level: number;
  lives: number;
  score: number;
  cells: string[];
  dotsLeft: number;
  pac: Mover & { want: number; face: number };
  ghosts: Ghost[];
  /** Seconds of power pellet left. */
  fright: number;
  combo: number;
  chase: boolean;
  modeTimer: number;
  clock: number;
}

export function cellAt(state: State, c: number, r: number): string {
  if (r < 0 || r >= ROWS) return "#";
  return state.cells[r * COLS + wrap(c)] ?? "#";
}

function isOpen(ch: string): boolean {
  return ch !== "#" && ch !== "-" && ch !== "G";
}

function canGo(state: State, m: Mover, dir: number): boolean {
  return dir >= 0 && isOpen(cellAt(state, m.c + dx(dir), m.r + dy(dir)));
}

export function position(m: Mover): { x: number; y: number } {
  return { x: m.c + dx(m.dir) * m.t, y: m.r + dy(m.dir) * m.t };
}

function loadMaze(state: State): void {
  state.cells = MAZE.flatMap((row) => row.split("").map((ch) => (ch === "P" ? " " : ch)));
  state.dotsLeft = state.cells.filter((ch) => ch === "." || ch === "o").length;
}

function resetActors(state: State): void {
  state.pac = { ...PAC_START, dir: -1, t: 0, want: -1, face: LEFT };
  state.ghosts = [
    { id: 0, ...GATE, dir: LEFT, t: 0, state: "normal", scared: false, release: 0 },
    { id: 1, c: 9, r: 9, dir: -1, t: 0, state: "house", scared: false, release: 3 },
    { id: 2, c: 8, r: 9, dir: -1, t: 0, state: "house", scared: false, release: 7 },
    { id: 3, c: 10, r: 9, dir: -1, t: 0, state: "house", scared: false, release: 11 },
  ];
  state.fright = 0;
  state.combo = 0;
  state.chase = false;
  state.modeTimer = 6;
}

/** `level` lets the player start on a later, harder level. */
export function createState(level = 1): State {
  const state: State = {
    phase: "playing",
    pause: 0,
    level,
    lives: START_LIVES,
    score: 0,
    cells: [],
    dotsLeft: 0,
    pac: { ...PAC_START, dir: -1, t: 0, want: -1, face: LEFT },
    ghosts: [],
    fright: 0,
    combo: 0,
    chase: false,
    modeTimer: 6,
    clock: 0,
  };
  loadMaze(state);
  resetActors(state);
  return state;
}

function ghostSpeed(level: number): number {
  return Math.min(6.2, 5 + level * 0.2);
}
function frightTime(level: number): number {
  return Math.max(2, 7 - level);
}

let homeDist: number[] | undefined;
/** Steps from every open tile to the ghost-house gate, for eaten ghosts heading home. */
function homeDistance(c: number, r: number): number {
  if (!homeDist) {
    const open = MAZE.flatMap((row) => row.split("").map(isOpen));
    const dist = open.map(() => Infinity);
    const queue = [GATE.r * COLS + GATE.c];
    dist[GATE.r * COLS + GATE.c] = 0;
    for (let head = 0; head < queue.length; head += 1) {
      const at = queue[head] ?? 0;
      const here = dist[at] ?? 0;
      for (let dir = 0; dir < 4; dir += 1) {
        const nr = Math.floor(at / COLS) + dy(dir);
        if (nr < 0 || nr >= ROWS) continue;
        const next = nr * COLS + wrap((at % COLS) + dx(dir));
        if (open[next] && dist[next] === Infinity) {
          dist[next] = here + 1;
          queue.push(next);
        }
      }
    }
    homeDist = dist;
  }
  return homeDist[r * COLS + wrap(c)] ?? Infinity;
}

function ghostTarget(state: State, ghost: Ghost): { c: number; r: number } {
  const corner = CORNERS[ghost.id % CORNERS.length] ?? CORNERS[0];
  if (!state.chase) return corner;
  const { pac } = state;
  const blinky = state.ghosts[0];
  switch (ghost.id) {
    case 1:
      return { c: pac.c + dx(pac.face) * 4, r: pac.r + dy(pac.face) * 4 };
    case 2: {
      const ahead = { c: pac.c + dx(pac.face) * 2, r: pac.r + dy(pac.face) * 2 };
      return blinky ? { c: ahead.c * 2 - blinky.c, r: ahead.r * 2 - blinky.r } : ahead;
    }
    case 3:
      return (ghost.c - pac.c) ** 2 + (ghost.r - pac.r) ** 2 > 36 ? pac : corner;
    default:
      return pac;
  }
}

function chooseGhostDir(state: State, ghost: Ghost, rng: () => number): number {
  let options = [UP, LEFT, DOWN, RIGHT].filter(
    (dir) => dir !== opposite(ghost.dir) && canGo(state, ghost, dir),
  );
  if (options.length === 0) options = [opposite(ghost.dir)].filter((dir) => canGo(state, ghost, dir));
  if (options.length === 0) return -1;
  if (ghost.scared) return options[Math.floor(rng() * options.length)] ?? -1;

  const target = ghost.state === "eaten" ? null : ghostTarget(state, ghost);
  let best = -1;
  let bestScore = Infinity;
  for (const dir of options) {
    const c = ghost.c + dx(dir);
    const r = ghost.r + dy(dir);
    const score = target ? (c - target.c) ** 2 + (r - target.r) ** 2 : homeDistance(c, r);
    if (score < bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return best;
}

function turnAround(m: Mover): void {
  if (m.dir < 0) return;
  if (m.t > 0) {
    m.c = wrap(m.c + dx(m.dir));
    m.r += dy(m.dir);
    m.t = 1 - m.t;
  }
  m.dir = opposite(m.dir);
}

/** Moves `dist` tiles, calling `arrive` at each tile centre to pick the next direction. */
function advance(m: Mover, dist: number, arrive: () => number): void {
  let left = dist;
  if (m.dir < 0) m.dir = arrive();
  while (left > 0 && m.dir >= 0) {
    const remain = 1 - m.t;
    if (left < remain) {
      m.t += left;
      return;
    }
    left -= remain;
    m.c = wrap(m.c + dx(m.dir));
    m.r += dy(m.dir);
    m.t = 0;
    m.dir = arrive();
  }
}

function eatAt(state: State): void {
  const { pac } = state;
  const i = pac.r * COLS + pac.c;
  const ch = state.cells[i];
  if (ch !== "." && ch !== "o") return;
  state.cells[i] = " ";
  state.dotsLeft -= 1;
  state.score += ch === "o" ? PELLET_POINTS : DOT_POINTS;
  if (ch === "o") {
    state.fright = frightTime(state.level);
    state.combo = 0;
    for (const ghost of state.ghosts) {
      if (ghost.state !== "normal") continue;
      ghost.scared = true;
      turnAround(ghost);
    }
  }
}

/** True when Pac-Man was caught. */
function touchGhosts(state: State): boolean {
  const pac = position(state.pac);
  for (const ghost of state.ghosts) {
    if (ghost.state !== "normal") continue;
    const at = position(ghost);
    if (Math.abs(at.x - pac.x) >= TOUCH || Math.abs(at.y - pac.y) >= TOUCH) continue;
    if (!ghost.scared) return true;
    state.score += GHOST_POINTS * 2 ** state.combo;
    state.combo += 1;
    ghost.scared = false;
    ghost.state = "eaten";
  }
  return false;
}

function loseLife(state: State): void {
  state.lives -= 1;
  if (state.lives <= 0) {
    state.phase = "over";
    return;
  }
  const want = state.pac.want;
  resetActors(state);
  state.pac.want = want;
  state.phase = "pause";
  state.pause = 1.2;
}

function tick(state: State, dt: number, rng: () => number): void {
  if (state.phase === "pause") {
    state.pause -= dt;
    if (state.pause <= 0) state.phase = "playing";
    return;
  }
  state.clock += dt;
  const { pac } = state;

  if (state.fright > 0) {
    state.fright -= dt;
    if (state.fright <= 0) for (const ghost of state.ghosts) ghost.scared = false;
  } else {
    state.modeTimer -= dt;
    if (state.modeTimer <= 0) {
      state.chase = !state.chase;
      state.modeTimer = state.chase ? 20 : 5;
    }
  }

  // Pac-Man can turn back at any moment, but only turns corners at tile centres.
  if (pac.dir >= 0 && pac.want === opposite(pac.dir)) turnAround(pac);
  advance(pac, PAC_SPEED * dt, () => {
    eatAt(state);
    if (canGo(state, pac, pac.want)) return pac.want;
    return canGo(state, pac, pac.dir) ? pac.dir : -1;
  });
  if (pac.dir >= 0) pac.face = pac.dir;

  if (touchGhosts(state)) return loseLife(state);

  for (const ghost of state.ghosts) {
    if (ghost.state === "house") {
      ghost.release -= dt;
      if (ghost.release <= 0) {
        ghost.c = GATE.c;
        ghost.r = GATE.r;
        ghost.t = 0;
        ghost.dir = rng() < 0.5 ? LEFT : RIGHT;
        ghost.state = "normal";
      }
      continue;
    }
    const speed =
      ghost.state === "eaten" ? EATEN_SPEED : ghost.scared ? SCARED_SPEED : ghostSpeed(state.level);
    advance(ghost, speed * dt, () => {
      if (ghost.state === "eaten" && ghost.c === GATE.c && ghost.r === GATE.r) {
        // Back home: wait a moment, then come out again.
        ghost.c = HOUSE.c;
        ghost.r = HOUSE.r;
        ghost.state = "house";
        ghost.release = 1.5;
        return -1;
      }
      return chooseGhostDir(state, ghost, rng);
    });
  }

  if (touchGhosts(state)) return loseLife(state);

  if (state.dotsLeft === 0) {
    state.level += 1;
    loadMaze(state);
    resetActors(state);
    state.phase = "pause";
    state.pause = 1.5;
  }
}

/** Advances the game by `dt` seconds. `rng` returns numbers in [0, 1). */
export function step(state: State, dt: number, rng: () => number): void {
  const parts = Math.max(1, Math.ceil(dt * 60));
  for (let i = 0; i < parts && state.phase !== "over"; i += 1) tick(state, dt / parts, rng);
}
