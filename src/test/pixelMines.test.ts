import { describe, expect, it } from "vitest";
import {
  LEVELS,
  cellPoints,
  createBoard,
  dig,
  minesLeft,
  neighbours,
  toggleFlag,
  winBonus,
  type Board,
} from "@/games/pixelMines/engine";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** A 8x8 board with mines exactly where the test wants them. */
function boardWith(mines: number[]): Board {
  const board = createBoard(1);
  board.mines = mines.length;
  for (const m of mines) {
    const cell = board.cells[m];
    if (cell) cell.mine = true;
  }
  board.cells.forEach((cell, i) => {
    cell.near = neighbours(board, i).filter((n) => board.cells[n]?.mine).length;
  });
  board.laid = true;
  return board;
}

describe("Pixel Mines rules", () => {
  it.each(LEVELS.map((spec, i) => [i + 1, spec] as const))(
    "level %i lays the right number of mines and never under the first dig",
    (level, spec) => {
      for (let seed = 1; seed <= 20; seed += 1) {
        const board = createBoard(level);
        const first = (seed * 7) % board.cells.length;
        const opened = dig(board, first, seeded(seed));
        expect(board.cells.filter((cell) => cell.mine)).toHaveLength(spec.mines);
        expect(board.phase).not.toBe("lost");
        expect(board.cells[first]?.near).toBe(0);
        expect(opened).toBeGreaterThanOrEqual(4);
      }
    },
  );

  it("counts the mines around each cell", () => {
    const board = boardWith([0, 2]);
    expect(board.cells[1]?.near).toBe(2);
    expect(board.cells[9]?.near).toBe(2);
    expect(board.cells[8]?.near).toBe(1);
    expect(board.cells[63]?.near).toBe(0);
  });

  it("opens the whole empty area from one dig, and wins when only mines are left", () => {
    const board = boardWith([0]);
    expect(dig(board, 63, seeded(1))).toBe(63);
    expect(board.phase).toBe("won");
  });

  it("loses on digging a mine", () => {
    const board = boardWith([0, 20]);
    expect(dig(board, 20, seeded(1))).toBe(0);
    expect(board.phase).toBe("lost");
    expect(board.hit).toBe(20);
    expect(dig(board, 63, seeded(1))).toBe(0);
  });

  it("does not dig a flagged cell", () => {
    const board = boardWith([0]);
    toggleFlag(board, 0);
    expect(minesLeft(board)).toBe(0);
    expect(dig(board, 0, seeded(1))).toBe(0);
    expect(board.phase).toBe("playing");
    toggleFlag(board, 0);
    expect(minesLeft(board)).toBe(1);
  });

  it("digs around a number once its mines are flagged", () => {
    // Mines in a row across the board keep the two halves apart.
    const board = boardWith([16, 17, 18, 19, 20, 21, 22, 23, 1]);
    dig(board, 0, seeded(1));
    expect(board.cells[0]?.open).toBe(true);
    expect(board.cells[0]?.near).toBe(1);
    expect(board.cells[8]?.open).toBe(false);
    expect(dig(board, 0, seeded(1))).toBe(0);
    toggleFlag(board, 1);
    expect(dig(board, 0, seeded(1))).toBe(2);
    expect(board.cells[8]?.open).toBe(true);
    expect(board.cells[9]?.open).toBe(true);
    expect(board.phase).toBe("playing");
  });

  it("scores 10 per cell and a quicker win bonus, both times the level", () => {
    expect(cellPoints(1)).toBe(10);
    expect(cellPoints(3)).toBe(30);
    expect(winBonus(1, 0)).toBe(600);
    expect(winBonus(1, 100)).toBe(500);
    expect(winBonus(1, 900)).toBe(300);
    expect(winBonus(4, 900)).toBe(1200);
  });
});
