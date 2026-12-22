export const COLS = 9;
export const ROWS = 32;
export const VIEW_ROWS = 8;
export const CELL = 20;
export const W = COLS * CELL;
export const H = VIEW_ROWS * CELL;
export type Zone = 'goal' | 'space' | 'zombie' | 'road' | 'median' | 'start';
export function zoneFor(row: number): Zone {
  if (row === 0) return 'goal';
  if (row <= 8) return 'space';
  if ([9, 13, 16, 20, 24].includes(row)) return 'median';
  if (row <= 15) return 'zombie';
  if (row >= ROWS - 2) return 'start';
  return 'road';
}
/** Keep the hopper one row above the bottom, clamped at either end of the world. */
export function cameraTop(row: number): number {
  return Math.max(0, Math.min(ROWS - VIEW_ROWS, row - (VIEW_ROWS - 2))) * CELL;
}
export const COUCHES = [1, 3, 5, 7] as const;
export const MAX_LEVEL = 8;
export const RUN_TIME = 60;
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Kind = 'car' | 'chair' | 'van' | 'scooter' | 'zombie' | 'barrel' | 'rock' | 'satellite' | 'capsule';
export interface Mover { row: number; x: number; width: number; speed: number; kind: Kind }
export interface State {
  phase: 'ready' | 'playing' | 'clear' | 'over';
  level: number; lives: number; score: number; time: number;
  x: number; row: number; fromX: number; fromRow: number; hop: number;
  bestRow: number; grace: number; filled: number[]; movers: Mover[];
  bonus: { col: number; kind: 'briefcase' | 'burger' | 'shake' } | null;
  bonusIn: number; bonusTime: number; quip: string;
  sound: 'hop' | 'bonus' | 'couch' | 'crash' | null;
}
export function speedMultiplier(level: number) { return 1 + (level - 1) * 0.15; }
function makeMovers(level: number): Mover[] {
  const spaceKinds: Kind[] = ['rock', 'satellite', 'capsule'];
  const roadKinds: Kind[] = ['car', 'chair', 'scooter'];
  return Array.from({ length: ROWS - 1 }, (_, i) => i + 1).flatMap(row => {
    const zone = zoneFor(row);
    if (zone === 'median' || zone === 'start') return [];
    const space = zone === 'space';
    const kind = space ? spaceKinds[(row - 1) % 3] ?? 'rock'
      : zone === 'zombie' ? row % 2 === 0 ? 'zombie' : 'barrel'
      : roadKinds[row % 3] ?? 'car';
    const width = space ? 2.5 : kind === 'car' ? 1.7 : kind === 'scooter' ? 1.2 : 1;
    const speed = (row % 2 === 0 ? 1 : -1) * (space ? 0.55 + row % 4 * 0.07 : zone === 'zombie' ? 0.48 : 0.85 + row % 3 * 0.18) * speedMultiplier(level);
    return Array.from({ length: space ? 3 : 2 }, (_, n) => ({ row, x: n * (space ? 4 : 5.8) - 2 + (row % 3), width, speed, kind: kind === 'scooter' && n === 1 ? 'van' : kind }));
  });
}
export function createState(level = 1): State {
  level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return { phase: 'ready', level, lives: 3, score: 0, time: RUN_TIME, x: 4.5, row: ROWS - 1, fromX: 4.5, fromRow: ROWS - 1, hop: 0, bestRow: ROWS - 1, grace: 0, filled: [], movers: makeMovers(level), bonus: null, bonusIn: 5, bonusTime: 0, quip: '', sound: null };
}
function resetCrossing(s: State) {
  s.x = 4.5; s.row = ROWS - 1; s.fromX = s.x; s.fromRow = s.row; s.hop = 0; s.bestRow = ROWS - 1; s.time = RUN_TIME;
}
export function loseLife(s: State, cause: 'space' | 'chair' | 'zombie' | 'traffic' | 'time' | 'couch') {
  s.lives -= 1; s.sound = 'crash';
  s.quip = cause === 'chair' ? 'Watch out for the chair.' : cause === 'space' ? 'Missed the moon shuttle.' : cause === 'zombie' ? 'Hit by a zombie? Classic.' : "Should’ve stayed on the couch, Pavel.";
  if (s.lives <= 0) s.phase = 'over';
  else { resetCrossing(s); s.grace = 0.7; }
}
export function hop(s: State, dir: Direction): boolean {
  if (s.phase === 'over' || s.phase === 'clear' || s.hop > 0 || s.grace > 0) return false;
  const row = s.row + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0);
  const x = Math.floor(s.x) + 0.5 + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0);
  if (row < 0 || row >= ROWS || x < 0.5 || x > COLS - 0.5) return false;
  s.phase = 'playing'; s.fromX = s.x; s.fromRow = s.row; s.x = x; s.row = row; s.hop = 0.14; s.sound = 'hop';
  return true;
}
export function checkLanding(s: State) {
  if (s.phase !== 'playing' || s.hop > 0 || s.grace > 0) return;
  if (s.row === 0) {
    const col = Math.floor(s.x);
    if (!(COUCHES as readonly number[]).includes(col) || s.filled.includes(col)) { loseLife(s, 'couch'); return; }
    s.filled.push(col); s.score += 200 + Math.ceil(s.time) * 5; s.sound = 'couch';
    if (s.filled.length === COUCHES.length) { s.score += 1000 * s.level; s.phase = 'clear'; }
    else resetCrossing(s);
    return;
  }
  if (zoneFor(s.row) === 'space') {
    const platform = s.movers.find(m => m.row === s.row && s.x >= m.x + 0.12 && s.x <= m.x + m.width - 0.12);
    if (!platform || s.x < 0.2 || s.x > COLS - 0.2) { loseLife(s, 'space'); return; }
  } else if (zoneFor(s.row) === 'road' || zoneFor(s.row) === 'zombie') {
    const hazard = s.movers.find(m => m.row === s.row && s.x + 0.22 > m.x && s.x - 0.22 < m.x + m.width);
    if (hazard) { loseLife(s, hazard.kind === 'chair' ? 'chair' : zoneFor(s.row) === 'zombie' ? 'zombie' : 'traffic'); return; }
  }
  if (s.row < s.bestRow) { s.score += (s.bestRow - s.row) * 10; s.bestRow = s.row; }
  if (s.row === 16 && s.bonus && Math.floor(s.x) === s.bonus.col) { s.score += 100; s.bonus = null; s.sound = 'bonus'; }
}
export function step(s: State, dt: number, rng: () => number = Math.random) {
  if (s.phase !== 'playing') return;
  if (s.grace > 0) { s.grace = Math.max(0, s.grace - dt); return; }
  s.time -= dt;
  if (s.time <= 0) { loseLife(s, 'time'); return; }
  if (s.hop <= 0 && zoneFor(s.row) === 'space') {
    const platform = s.movers.find(m => m.row === s.row && s.x >= m.x && s.x <= m.x + m.width);
    if (platform) s.x += platform.speed * dt;
  }
  for (const m of s.movers) {
    m.x += m.speed * dt;
    if (m.x > COLS + 2) m.x = -m.width - 1;
    if (m.x + m.width < -2) m.x = COLS + 1;
  }
  s.hop = Math.max(0, s.hop - dt);
  s.bonusIn -= dt; s.bonusTime -= dt;
  if (s.bonusTime <= 0) s.bonus = null;
  if (s.bonusIn <= 0) {
    s.bonus = { col: Math.min(8, Math.floor(rng() * COLS)), kind: (['briefcase', 'burger', 'shake'] as const)[Math.floor(rng() * 3)] ?? 'burger' };
    s.bonusTime = 7; s.bonusIn = 12;
  }
  checkLanding(s);
}
export function nextLevel(s: State): State {
  const next = createState(Math.min(MAX_LEVEL, s.level + 1));
  next.score = s.score; next.lives = s.lives;
  return next;
}
