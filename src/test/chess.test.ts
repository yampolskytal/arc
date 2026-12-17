import { describe, expect, it } from "vitest";
import { Chess, type Square } from "chess.js";
import { pickMove } from "@/games/chess/ai";
import { PUZZLES } from "@/games/chess/puzzles";
import {
  TRAINING_POINTS,
  drawPoints,
  isAnswer,
  moveText,
  puzzlesFor,
  resolveMove,
  winPoints,
  type PlainMove,
} from "@/games/chess/training";

function plain(text: string): PlainMove {
  const move: PlainMove = { from: text.slice(0, 2) as Square, to: text.slice(2, 4) as Square };
  const promotion = text.charAt(4);
  if (promotion === "q" || promotion === "r" || promotion === "b" || promotion === "n") {
    move.promotion = promotion;
  }
  return move;
}

function matingMoves(game: Chess): string[] {
  return game
    .moves({ verbose: true })
    .filter((move) => move.san.endsWith("#"))
    .map((move) => move.from + move.to + (move.promotion ?? ""));
}

const BACK_RANK = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";

describe("Chess training puzzles", () => {
  it("has puzzles for both training levels", () => {
    expect(puzzlesFor(1).length).toBeGreaterThanOrEqual(20);
    expect(puzzlesFor(2).length).toBeGreaterThanOrEqual(15);
    expect(puzzlesFor(1).every((p) => p.mateIn === 1)).toBe(true);
    expect(puzzlesFor(2).every((p) => p.mateIn === 2)).toBe(true);
    expect(new Set(PUZZLES.map((p) => p.fen)).size).toBe(PUZZLES.length);
  });

  it("gives every mate-in-1 exactly one checkmating move", () => {
    for (const puzzle of puzzlesFor(1)) {
      expect(matingMoves(new Chess(puzzle.fen))).toEqual([puzzle.move]);
    }
  });

  it("gives every mate-in-2 a first move that forces mate whatever the reply", () => {
    for (const puzzle of puzzlesFor(2)) {
      const game = new Chess(puzzle.fen);
      expect(matingMoves(game)).toEqual([]);
      game.move(plain(puzzle.move));
      const replies = game.moves({ verbose: true });
      expect(replies.length).toBeGreaterThan(0);
      for (const reply of replies) {
        game.move(reply);
        expect(matingMoves(game).length).toBeGreaterThan(0);
        game.undo();
      }
    }
  });

  it("accepts only checkmate as the answer to a mate in 1", () => {
    const puzzle = { mateIn: 1 as const, fen: BACK_RANK, move: "a1a8" };
    const game = new Chess(BACK_RANK);
    expect(isAnswer(game, puzzle, 0, plain("a1a8"))).toBe(true);
    expect(isAnswer(game, puzzle, 0, plain("a1a7"))).toBe(false);
    expect(game.fen()).toBe(BACK_RANK);
  });

  it("wants the forcing move first in a mate in 2, then any checkmate", () => {
    const puzzle = puzzlesFor(2)[0];
    if (!puzzle) throw new Error("no mate-in-2 puzzles");
    const game = new Chess(puzzle.fen);
    const wrong = game.moves({ verbose: true }).find((m) => m.from + m.to !== puzzle.move.slice(0, 4));
    expect(isAnswer(game, puzzle, 0, plain(puzzle.move))).toBe(true);
    if (wrong) expect(isAnswer(game, puzzle, 0, { from: wrong.from, to: wrong.to })).toBe(false);
    game.move(plain(puzzle.move));
    const reply = game.moves({ verbose: true })[0];
    if (!reply) throw new Error("no reply");
    game.move(reply);
    const finish = matingMoves(game)[0];
    if (!finish) throw new Error("no mate");
    expect(isAnswer(game, puzzle, 1, plain(finish))).toBe(true);
  });

  it("scores 100 for a mate in 1 and 250 for a mate in 2", () => {
    expect(TRAINING_POINTS).toEqual({ 1: 100, 2: 250 });
  });
});

describe("Chess moves", () => {
  it("only makes legal moves and promotes a pawn to a queen", () => {
    const game = new Chess();
    expect(resolveMove(game, "e2", "e4")).toEqual({ from: "e2", to: "e4" });
    expect(resolveMove(game, "e2", "e5")).toBeNull();
    expect(resolveMove(game, "e7", "e5")).toBeNull();
    const promote = new Chess("8/P6k/8/8/8/8/8/K7 w - - 0 1");
    expect(resolveMove(promote, "a7", "a8")).toEqual({ from: "a7", to: "a8", promotion: "q" });
    expect(moveText({ from: "a7", to: "a8", promotion: "q" })).toBe("a7a8q");
  });
});

describe("Chess computer", () => {
  it.each([1, 2, 3])("plays a checkmate when there is one (strength %i)", (strength) => {
    const game = new Chess(BACK_RANK);
    const move = pickMove(game, strength, () => 0);
    expect(move).toEqual({ from: "a1", to: "a8" });
  });

  it("takes a queen left hanging", () => {
    const game = new Chess("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1");
    expect(pickMove(game, 2, () => 0)).toEqual({ from: "d1", to: "d5" });
  });

  it("does not take a defended pawn with its queen", () => {
    const game = new Chess("4k3/2p5/3p4/8/8/8/8/3QK3 w - - 0 1");
    const move = pickMove(game, 2, () => 0);
    expect(move && move.from + move.to).not.toBe("d1d6");
  });

  it("has no move when the game is over", () => {
    const game = new Chess(BACK_RANK);
    game.move({ from: "a1", to: "a8" });
    expect(pickMove(game, 2)).toBeNull();
  });

  it.each([1, 2, 3])("always plays legal moves and leaves the board as it found it (strength %i)", (strength) => {
    const game = new Chess();
    const plies = strength === 3 ? 8 : 24;
    for (let ply = 0; ply < plies && !game.isGameOver(); ply += 1) {
      const before = game.fen();
      const move = pickMove(game, strength);
      expect(game.fen()).toBe(before);
      expect(move).not.toBeNull();
      if (move) game.move(move);
    }
    expect(game.history().length).toBeGreaterThan(0);
  });

  it("pays more for beating a stronger computer", () => {
    expect([1, 2, 3].map(winPoints)).toEqual([500, 1000, 1500]);
    expect([1, 2, 3].map(drawPoints)).toEqual([100, 200, 300]);
  });
});
