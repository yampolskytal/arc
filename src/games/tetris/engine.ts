export const COLS = 10;
export const ROWS = 20;
export const MAX_START_LEVEL = 10;
export const LINES_PER_LEVEL = 10;

export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";
export const TYPES: readonly PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];

const SHAPES: Record<PieceType, readonly string[]> = {
  I: ["....", "####", "....", "...."],
  O: ["##", "##"],
  T: [".#.", "###", "..."],
  S: [".##", "##.", "..."],
  Z: ["##.", ".##", "..."],
  J: ["#..", "###", "..."],
  L: ["..#", "###", "..."],
};

/** Square grid of filled cells; `cells[row][col]`. */
export type Shape = boolean[][];

export interface Piece {
  type: PieceType;
  shape: Shape;
  x: number;
  y: number;
}

export interface State {
  /** 0 = empty, otherwise 1 + index into TYPES (the block's colour). */
  board: number[][];
  piece: Piece;
  next: PieceType;
  bag: PieceType[];
  score: number;
  lines: number;
  lastClear: number[];
  level: number;
  startLevel: number;
  phase: "playing" | "over";
  /** Seconds since the piece last fell a row. */
  fall: number;
  /** Seconds the piece has been resting on something. */
  rest: number;
  /** Moves made while resting; limits how long a piece can be kept alive. */
  nudges: number;
  rng: () => number;
}

export function shapeOf(type: PieceType): Shape {
  return SHAPES[type].map((row) => row.split("").map((ch) => ch === "#"));
}

export function spawnPiece(type: PieceType): Piece {
  const shape = shapeOf(type);
  return { type, shape, x: Math.floor((COLS - shape.length) / 2), y: type === "I" ? -1 : 0 };
}

function rotated(shape: Shape, dir: 1 | -1): Shape {
  const n = shape.length;
  return shape.map((row, r) =>
    row.map((_, c) => (dir === 1 ? shape[n - 1 - c]?.[r] : shape[c]?.[n - 1 - r]) ?? false),
  );
}

export function fits(board: number[][], shape: Shape, x: number, y: number): boolean {
  for (let r = 0; r < shape.length; r += 1) {
    for (let c = 0; c < shape.length; c += 1) {
      if (!shape[r]?.[c]) continue;
      const bx = x + c;
      const by = y + r;
      if (bx < 0 || bx >= COLS || by >= ROWS) return false;
      if (by >= 0 && board[by]?.[bx]) return false;
    }
  }
  return true;
}

/** Each run of seven pieces contains every shape once, in a random order. */
function draw(state: Pick<State, "bag" | "rng">): PieceType {
  if (state.bag.length === 0) {
    const bag = [...TYPES];
    for (let i = bag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(state.rng() * (i + 1));
      const a = bag[i];
      const b = bag[j];
      if (a && b) {
        bag[i] = b;
        bag[j] = a;
      }
    }
    state.bag = bag;
  }
  return state.bag.pop() ?? "T";
}

/** `startLevel` lets the player begin on a faster level. */
export function createState(startLevel = 1, rng: () => number = Math.random): State {
  const level = Math.max(1, Math.min(MAX_START_LEVEL, startLevel));
  const seed = { bag: [] as PieceType[], rng };
  const first = draw(seed);
  const next = draw(seed);
  return {
    board: Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0)),
    piece: spawnPiece(first),
    next,
    bag: seed.bag,
    score: 0,
    lines: 0,
    lastClear: [],
    level,
    startLevel: level,
    phase: "playing",
    fall: 0,
    rest: 0,
    nudges: 0,
    rng,
  };
}

/** Seconds a piece takes to fall one row. */
export function fallTime(level: number): number {
  return Math.max(0.05, 0.8 * 0.82 ** (level - 1));
}

/** Points for clearing `lines` rows at once. */
export function clearScore(lines: number, level: number): number {
  return ([0, 100, 300, 500, 800][lines] ?? 0) * level;
}

function grounded(state: State): boolean {
  const { piece } = state;
  return !fits(state.board, piece.shape, piece.x, piece.y + 1);
}

function nudged(state: State): void {
  if (grounded(state) && state.nudges < 12) {
    state.nudges += 1;
    state.rest = 0;
  }
}

export function move(state: State, dx: number): boolean {
  const { piece } = state;
  if (state.phase === "over" || !fits(state.board, piece.shape, piece.x + dx, piece.y))
    return false;
  piece.x += dx;
  nudged(state);
  return true;
}

/** Turns the piece, shifting it sideways when a wall or block is in the way. */
export function rotate(state: State, dir: 1 | -1 = 1): boolean {
  const { piece } = state;
  if (state.phase === "over" || piece.type === "O") return false;
  const shape = rotated(piece.shape, dir);
  for (const kick of [0, -1, 1, -2, 2]) {
    if (fits(state.board, shape, piece.x + kick, piece.y)) {
      piece.shape = shape;
      piece.x += kick;
      nudged(state);
      return true;
    }
  }
  return false;
}

/** Row the piece would land on if dropped now. */
export function landingY(state: State): number {
  const { piece } = state;
  let y = piece.y;
  while (fits(state.board, piece.shape, piece.x, y + 1)) y += 1;
  return y;
}

function lock(state: State): void {
  const { piece, board } = state;
  const colour = TYPES.indexOf(piece.type) + 1;
  piece.shape.forEach((row, r) =>
    row.forEach((filled, c) => {
      const line = board[piece.y + r];
      if (filled && line) line[piece.x + c] = colour;
    }),
  );

  const kept = board.filter((row) => row.some((cell) => cell === 0));
  const cleared = ROWS - kept.length;
  if (cleared > 0) {
    state.lastClear = board.flatMap((row, i) => (row.every(Boolean) ? [i] : []));
    state.board = [...Array.from({ length: cleared }, () => Array<number>(COLS).fill(0)), ...kept];
    state.score += clearScore(cleared, state.level);
    state.lines += cleared;
    state.level = state.startLevel + Math.floor(state.lines / LINES_PER_LEVEL);
  }

  state.piece = spawnPiece(state.next);
  state.next = draw(state);
  state.fall = 0;
  state.rest = 0;
  state.nudges = 0;
  if (!fits(state.board, state.piece.shape, state.piece.x, state.piece.y)) state.phase = "over";
}

/** Pushes the piece down one row for 1 point. */
export function softDrop(state: State): boolean {
  if (state.phase === "over" || grounded(state)) return false;
  state.piece.y += 1;
  state.score += 1;
  state.fall = 0;
  return true;
}

/** Slams the piece to the bottom for 2 points a row. */
export function hardDrop(state: State): void {
  if (state.phase === "over") return;
  const y = landingY(state);
  state.score += (y - state.piece.y) * 2;
  state.piece.y = y;
  lock(state);
}

/** Advances gravity by `dt` seconds. */
export function step(state: State, dt: number): void {
  if (state.phase === "over") return;
  if (grounded(state)) {
    state.rest += dt;
    if (state.rest >= 0.4) lock(state);
    return;
  }
  state.rest = 0;
  state.fall += dt;
  const every = fallTime(state.level);
  while (state.fall >= every && !grounded(state)) {
    state.fall -= every;
    state.piece.y += 1;
  }
}
