export interface LevelSpec {
  cols: number;
  rows: number;
  mines: number;
}

/** Level 1 is the gentlest board; each one after is bigger with more mines. */
export const LEVELS: readonly LevelSpec[] = [
  { cols: 8, rows: 8, mines: 8 },
  { cols: 9, rows: 9, mines: 12 },
  { cols: 9, rows: 11, mines: 18 },
  { cols: 10, rows: 12, mines: 25 },
  { cols: 10, rows: 14, mines: 34 },
];

export interface Cell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  /** Mines in the eight cells around it. */
  near: number;
}

export interface Board {
  level: number;
  cols: number;
  rows: number;
  mines: number;
  cells: Cell[];
  /** Mines are laid on the first dig, so the first dig is always safe. */
  laid: boolean;
  phase: "playing" | "won" | "lost";
  /** Safe cells opened so far. */
  opened: number;
  /** The mine that was dug up, if any. */
  hit: number;
}

export function specOf(level: number): LevelSpec {
  const spec = LEVELS[Math.max(1, Math.min(LEVELS.length, level)) - 1];
  if (!spec) throw new Error("Pixel Mines has no levels");
  return spec;
}

export function createBoard(level: number): Board {
  const spec = specOf(level);
  return {
    level: Math.max(1, Math.min(LEVELS.length, level)),
    ...spec,
    cells: Array.from({ length: spec.cols * spec.rows }, () => ({
      mine: false,
      open: false,
      flag: false,
      near: 0,
    })),
    laid: false,
    phase: "playing",
    opened: 0,
    hit: -1,
  };
}

export function neighbours(board: Board, index: number): number[] {
  const col = index % board.cols;
  const row = Math.floor(index / board.cols);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const c = col + dc;
      const r = row + dr;
      if ((dc !== 0 || dr !== 0) && c >= 0 && r >= 0 && c < board.cols && r < board.rows) {
        out.push(r * board.cols + c);
      }
    }
  }
  return out;
}

function layMines(board: Board, safe: number, rng: () => number): void {
  const keepClear = new Set([safe, ...neighbours(board, safe)]);
  const spots = board.cells.map((_, i) => i).filter((i) => !keepClear.has(i));
  for (let placed = 0; placed < board.mines && spots.length > 0; placed += 1) {
    const pick = Math.floor(rng() * spots.length);
    const [spot] = spots.splice(pick, 1);
    const cell = spot === undefined ? undefined : board.cells[spot];
    if (cell) cell.mine = true;
  }
  board.cells.forEach((cell, i) => {
    cell.near = neighbours(board, i).filter((n) => board.cells[n]?.mine).length;
  });
  board.laid = true;
}

function open(board: Board, start: number): number {
  let count = 0;
  const queue = [start];
  while (queue.length > 0) {
    const index = queue.pop();
    const cell = index === undefined ? undefined : board.cells[index];
    if (index === undefined || !cell || cell.open || cell.flag) continue;
    if (cell.mine) {
      board.phase = "lost";
      board.hit = index;
      return count;
    }
    cell.open = true;
    count += 1;
    // An empty cell opens everything around it.
    if (cell.near === 0) queue.push(...neighbours(board, index));
  }
  board.opened += count;
  if (board.opened === board.cells.length - board.mines) board.phase = "won";
  return count;
}

/**
 * Digs a cell. On an open number whose flags match, it digs the cells around it.
 * Returns how many safe cells were opened.
 */
export function dig(board: Board, index: number, rng: () => number): number {
  const cell = board.cells[index];
  if (board.phase !== "playing" || !cell || cell.flag) return 0;
  if (!board.laid) layMines(board, index, rng);
  if (!cell.open) return open(board, index);

  const around = neighbours(board, index);
  const flags = around.filter((n) => board.cells[n]?.flag).length;
  if (cell.near === 0 || flags !== cell.near) return 0;
  let count = 0;
  for (const n of around) {
    if (board.phase !== "playing") break;
    const before = board.opened;
    open(board, n);
    count += board.opened - before;
  }
  return count;
}

export function toggleFlag(board: Board, index: number): void {
  const cell = board.cells[index];
  if (board.phase !== "playing" || !cell || cell.open) return;
  cell.flag = !cell.flag;
}

export function minesLeft(board: Board): number {
  return board.mines - board.cells.filter((cell) => cell.flag).length;
}

/** Points for each safe cell opened. */
export function cellPoints(level: number): number {
  return 10 * level;
}

/** Bonus for clearing a board; quicker than five minutes earns more. */
export function winBonus(level: number, seconds: number): number {
  return level * (300 + Math.max(0, 300 - Math.floor(seconds)));
}
