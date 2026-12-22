export type Direction = "left" | "right" | "up" | "down";
export interface State {
  board: number[];
  score: number;
  moves: number;
  phase: "playing" | "won" | "over";
  continued: boolean;
  fresh: number[];
}

/** Standard 2048: pairs merge once per move, scoring the resulting tile. */
export function mergeLine(line: readonly number[]): { line: number[]; points: number; merged: number[] } {
  const packed = line.filter((value) => value !== 0);
  const result: number[] = [];
  const merged: number[] = [];
  let points = 0;
  for (let i = 0; i < packed.length; i += 1) {
    const value = packed[i] ?? 0;
    if (value === packed[i + 1]) {
      result.push(value * 2);
      merged.push(result.length - 1);
      points += value * 2;
      i += 1;
    } else result.push(value);
  }
  while (result.length < 4) result.push(0);
  return { line: result, points, merged };
}

export function slide(board: readonly number[], direction: Direction) {
  const next = [...board];
  const fresh: number[] = [];
  let points = 0;
  for (let n = 0; n < 4; n += 1) {
    const indices = Array.from({ length: 4 }, (_, i) => {
      if (direction === "left") return n * 4 + i;
      if (direction === "right") return n * 4 + 3 - i;
      if (direction === "up") return i * 4 + n;
      return (3 - i) * 4 + n;
    });
    const result = mergeLine(indices.map((i) => board[i] ?? 0));
    indices.forEach((index, i) => { next[index] = result.line[i] ?? 0; });
    result.merged.forEach((i) => { const index = indices[i]; if (index !== undefined) fresh.push(index); });
    points += result.points;
  }
  return { board: next, points, fresh, changed: next.some((value, i) => value !== board[i]) };
}

export function canMove(board: readonly number[]): boolean {
  return board.some((value, i) => value === 0 ||
    (i % 4 < 3 && value === board[i + 1]) || (i < 12 && value === board[i + 4]));
}

function spawn(board: number[], rng: () => number): number {
  const empty = board.flatMap((value, i) => value === 0 ? [i] : []);
  const index = empty[Math.min(empty.length - 1, Math.floor(rng() * empty.length))];
  if (index === undefined) return -1;
  board[index] = rng() < 0.9 ? 2 : 4;
  return index;
}

export function createState(rng: () => number = Math.random): State {
  const board = Array<number>(16).fill(0);
  const fresh = [spawn(board, rng), spawn(board, rng)];
  return { board, score: 0, moves: 0, phase: "playing", continued: false, fresh };
}

export function move(state: State, direction: Direction, rng: () => number = Math.random): State {
  if (state.phase !== "playing") return state;
  const result = slide(state.board, direction);
  if (!result.changed) return canMove(state.board) ? state : { ...state, phase: "over" };
  const spawned = spawn(result.board, rng);
  const phase = !state.continued && result.board.some((value) => value >= 2048)
    ? "won" : canMove(result.board) ? "playing" : "over";
  return {
    ...state, board: result.board, score: state.score + result.points,
    moves: state.moves + 1, fresh: [...result.fresh, spawned], phase,
  };
}

export function keepPlaying(state: State): State {
  if (state.phase !== "won") return state;
  return { ...state, continued: true, phase: canMove(state.board) ? "playing" : "over" };
}