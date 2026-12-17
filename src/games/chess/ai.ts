import type { Chess, PieceSymbol } from "chess.js";

export const MAX_STRENGTH = 3;

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100_000;

/** The parts of chess.js's fast internal move list that the search relies on. */
interface RawMove {
  color: "w" | "b";
  /** 0x88 board squares. */
  from: number;
  to: number;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
}

interface Internals {
  _moves(): RawMove[];
  _makeMove(move: RawMove): void;
  _undoMove(): unknown;
}

export interface PickedMove {
  from: string;
  to: string;
  promotion?: PieceSymbol;
}

function squareName(square: number): string {
  return "abcdefgh".charAt(square & 15) + String(8 - (square >> 4));
}

/** Small bonus for standing in the middle (pieces) or marching forward (pawns). */
function placement(piece: PieceSymbol, color: "w" | "b", square: number): number {
  const file = square & 15;
  const row = square >> 4;
  const centre = 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(row - 3.5));
  if (piece === "p") return (color === "w" ? 6 - row : row - 1) * 6 + centre * 4;
  if (piece === "n" || piece === "b") return centre * 10;
  if (piece === "q") return centre * 3;
  if (piece === "k") return -centre * 12;
  return 0;
}

/** How much a move improves the mover's position. */
function gain(move: RawMove): number {
  let score =
    placement(move.promotion ?? move.piece, move.color, move.to) -
    placement(move.piece, move.color, move.from);
  if (move.captured) {
    score += VALUE[move.captured];
    score += placement(move.captured, move.color === "w" ? "b" : "w", move.to);
  }
  if (move.promotion) score += VALUE[move.promotion] - VALUE.p;
  return score;
}

function ordered(moves: RawMove[]): RawMove[] {
  return moves
    .map((move) => ({ move, score: gain(move) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.move);
}

function search(game: Chess, raw: Internals, depth: number, alpha: number, beta: number): number {
  const moves = raw._moves();
  if (moves.length === 0) return game.isCheck() ? -MATE - depth : 0;
  if (depth === 0) return 0;
  let best = -Infinity;
  for (const move of ordered(moves)) {
    raw._makeMove(move);
    const score = gain(move) - search(game, raw, depth - 1, -beta, -alpha);
    raw._undoMove();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Picks a move for the side to move. Strength 1 grabs what looks good right now
 * and is a little careless; 2 and 3 also weigh up the replies.
 */
export function pickMove(game: Chess, strength: number, rng: () => number = Math.random): PickedMove | null {
  const raw = game as unknown as Internals;
  const moves = raw._moves();
  if (moves.length === 0) return null;
  const level = Math.max(1, Math.min(MAX_STRENGTH, strength));
  // Replies looked at after each candidate move.
  const depth = level - 1;
  const scored = ordered(moves).map((move) => {
    raw._makeMove(move);
    const score = gain(move) - search(game, raw, depth, -Infinity, Infinity);
    raw._undoMove();
    // A little noise keeps games from repeating; more of it on the easy level.
    return { move, score: score + rng() * (level === 1 ? 120 : 12) };
  });
  scored.sort((a, b) => b.score - a.score);
  const pick = scored[0]?.move;
  if (!pick) return null;
  return {
    from: squareName(pick.from),
    to: squareName(pick.to),
    ...(pick.promotion ? { promotion: pick.promotion } : {}),
  };
}
