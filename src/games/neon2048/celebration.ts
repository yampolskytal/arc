import type { Direction, State } from "./engine";

const messages: Record<number, string> = {
  128: "NICE!",
  256: "GREAT!",
  512: "AWESOME!",
  1024: "SO CLOSE!",
};

// The engine appends the newly dealt tile after all merge destinations.
export function mergeEffects(before: State, after: State, direction: Direction) {
  if (after.moves === before.moves || after.score === before.score) return null;
  const merged = after.fresh.slice(0, -1);
  const peak = Math.max(...merged.map((i) => after.board[i]!));
  const message = peak > Math.max(...before.board) ? messages[peak] : undefined;
  const vertical = direction === "up" || direction === "down";
  const sign = direction === "left" || direction === "up" ? 1 : -1;
  const sources = new Map<number, number[]>();
  for (let n = 0; n < 4; n++) {
    const line = Array.from({ length: 4 }, (_, j) => {
      const pos = sign > 0 ? j : 3 - j;
      return vertical ? pos * 4 + n : n * 4 + pos;
    });
    const occupied = line.filter((i) => before.board[i]);
    let cursor = 0;
    for (const to of line) {
      if (merged.includes(to)) {
        sources.set(to, occupied.slice(cursor, cursor + 2));
        cursor += 2;
      } else cursor++;
    }
  }
  return { message, peak, sources };
}
