import { Chess, type PieceSymbol, type Square } from "chess.js";
import { PUZZLES, type Puzzle } from "./puzzles";

export const TRAINING_LEVELS = 2;
export const TRAINING_LIVES = 3;
/** Points for solving a mate-in-1 and a mate-in-2 puzzle. */
export const TRAINING_POINTS: Record<1 | 2, number> = { 1: 100, 2: 250 };

export interface PlainMove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}

/** Training level 1 is mate in one move, level 2 is mate in two. */
export function puzzlesFor(level: number): Puzzle[] {
  return PUZZLES.filter((puzzle) => puzzle.mateIn === (level >= 2 ? 2 : 1));
}

export function moveText(move: PlainMove): string {
  return move.from + move.to + (move.promotion ?? "");
}

function mates(fen: string, move: PlainMove): boolean {
  const after = new Chess(fen);
  after.move(move);
  return after.isCheckmate();
}

/**
 * Turns a tap from one square to another into a legal move, or null.
 * A pawn reaching the last row becomes a queen, unless another piece is what
 * the puzzle needs or what gives checkmate.
 */
export function resolveMove(game: Chess, from: Square, to: Square, puzzle?: Puzzle): PlainMove | null {
  const options = game.moves({ square: from, verbose: true }).filter((move) => move.to === to);
  const first = options[0];
  if (!first) return null;
  if (!first.promotion) return { from, to };
  const wanted = puzzle && puzzle.move.startsWith(from + to) ? puzzle.move.charAt(4) : "";
  const fen = game.fen();
  const pick =
    options.find((move) => move.promotion === wanted) ??
    options.find((move) => move.promotion && mates(fen, { from, to, promotion: move.promotion })) ??
    options.find((move) => move.promotion === "q") ??
    first;
  return pick.promotion ? { from, to, promotion: pick.promotion } : { from, to };
}

/**
 * Whether `move` is right for the puzzle. `step` is how many moves the solver
 * has already made: the first move of a mate in two must be the one forcing
 * move; the last move of any puzzle just has to be checkmate.
 */
export function isAnswer(game: Chess, puzzle: Puzzle, step: number, move: PlainMove): boolean {
  if (puzzle.mateIn === 2 && step === 0) return moveText(move) === puzzle.move;
  return mates(game.fen(), move);
}

/** Points for beating the computer, and for holding it to a draw. */
export function winPoints(strength: number): number {
  return 500 * strength;
}
export function drawPoints(strength: number): number {
  return 100 * strength;
}
