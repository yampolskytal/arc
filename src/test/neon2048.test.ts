import { describe, expect, it } from "vitest";
import { canMove, createState, keepPlaying, mergeLine, move, slide, type State } from "@/games/neon2048/engine";

const zero = () => 0;
const stateWith = (board: number[]): State => ({
  board, score: 0, moves: 0, phase: "playing", continued: false, fresh: [],
});

describe("2048 merging", () => {
  it("slides through gaps and scores the merged tile", () => {
    expect(mergeLine([2, 0, 2, 0])).toEqual({ line: [4, 0, 0, 0], points: 4, merged: [0] });
  });
  it("merges each tile only once per move", () => {
    expect(mergeLine([2, 2, 4, 0]).line).toEqual([4, 4, 0, 0]);
    expect(mergeLine([2, 2, 2, 2])).toEqual({ line: [4, 4, 0, 0], points: 8, merged: [0, 1] });
    expect(mergeLine([4, 4, 4, 0]).line).toEqual([8, 4, 0, 0]);
  });
  it("uses the edge nearest the swipe in every direction", () => {
    const board = [2, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0];
    expect(slide(board, "left").board.slice(0, 4)).toEqual([4, 0, 0, 0]);
    expect(slide(board, "right").board.slice(0, 4)).toEqual([0, 0, 0, 4]);
    expect(slide(board, "up").board.filter((_, i) => i % 4 === 0)).toEqual([4, 0, 0, 0]);
    expect(slide(board, "down").board.filter((_, i) => i % 4 === 0)).toEqual([0, 0, 0, 4]);
    expect(board[0]).toBe(2);
  });
});

describe("2048 rounds", () => {
  it("starts with two tiles and no score", () => {
    const state = createState(zero);
    expect(state.board.filter(Boolean)).toEqual([2, 2]);
    expect(state.score).toBe(0);
  });
  it("spawns one tile and counts one move after a valid slide", () => {
    const before = stateWith([2, 2, ...Array<number>(14).fill(0)]);
    const after = move(before, "left", zero);
    expect(after.board.slice(0, 4)).toEqual([4, 2, 0, 0]);
    expect(after.score).toBe(4);
    expect(after.moves).toBe(1);
    expect(before.board.slice(0, 2)).toEqual([2, 2]);
  });
  it("does not spawn, score or count a move when nothing changes", () => {
    const state = stateWith([2, ...Array<number>(15).fill(0)]);
    expect(move(state, "left", () => { throw new Error("must not spawn"); })).toBe(state);
  });
  it("spawns a 4 for the upper ten percent of the value roll", () => {
    const after = move(stateWith([0, 2, ...Array<number>(14).fill(0)]), "left", () => 0.95);
    expect(after.board.filter(Boolean).sort()).toEqual([2, 4]);
  });
  it("wins at 2048, pauses, and can continue without winning again", () => {
    const won = move(stateWith([1024, 1024, ...Array<number>(14).fill(0)]), "left", zero);
    expect(won.phase).toBe("won");
    expect(won.score).toBe(2048);
    expect(move(won, "right", zero)).toBe(won);
    const continued = move(keepPlaying(won), "right", zero);
    expect(continued.phase).toBe("playing");
    expect(continued.board).toContain(2048);
  });
  it("allows full boards with adjacent matches but ends when no move is possible", () => {
    const full = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
    expect(canMove(full)).toBe(false);
    const lost = move(stateWith(full), "up", zero);
    expect(lost.phase).toBe("over");
    expect(move(lost, "down", zero)).toBe(lost);
    full[0] = 4;
    expect(canMove(full)).toBe(true);
  });
  it("detects a blocked board immediately after the last spawn", () => {
    const state = stateWith([0, 4, 2, 4, 2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4]);
    const after = move(state, "left", zero);
    expect(after.phase).toBe("over");
    expect(after.moves).toBe(1);
  });
});