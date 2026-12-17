import type { Color, PieceSymbol } from "chess.js";

const SPRITES: Record<PieceSymbol, readonly string[]> = {
  p: [
    "..........",
    "....##....",
    "...####...",
    "...####...",
    "....##....",
    "...####...",
    "....##....",
    "...####...",
    "..######..",
    ".########.",
  ],
  r: [
    "..........",
    ".##.##.##.",
    ".########.",
    "..######..",
    "..######..",
    "..######..",
    "..######..",
    "..######..",
    ".########.",
    ".########.",
  ],
  n: [
    "..........",
    "...###....",
    "..#####...",
    ".###.###..",
    ".#######..",
    ".##.####..",
    "....####..",
    "...#####..",
    "..######..",
    ".########.",
  ],
  b: [
    "....##....",
    "...####...",
    "..##.###..",
    "..######..",
    "...####...",
    "....##....",
    "...####...",
    "...####...",
    "..######..",
    ".########.",
  ],
  q: [
    ".#..##..#.",
    ".#..##..#.",
    ".##.##.##.",
    ".########.",
    "..######..",
    "..######..",
    "...####...",
    "..######..",
    ".########.",
    ".########.",
  ],
  k: [
    "....##....",
    "...####...",
    "....##....",
    ".###..###.",
    ".########.",
    ".########.",
    "..######..",
    "...####...",
    ".########.",
    ".########.",
  ],
};

interface Run {
  x: number;
  y: number;
  width: number;
}

function runsOf(rows: readonly string[]): Run[] {
  const runs: Run[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row.charAt(x) !== "#") {
        x += 1;
        continue;
      }
      let end = x;
      while (row.charAt(end) === "#") end += 1;
      runs.push({ x, y, width: end - x });
      x = end;
    }
  });
  return runs;
}

const RUNS = Object.fromEntries(
  Object.entries(SPRITES).map(([type, rows]) => [type, runsOf(rows)]),
) as Record<PieceSymbol, Run[]>;

const OUTLINE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** A pixel-art chess piece with a one-pixel outline so it reads on any square. */
export function Piece({ type, color, flipped }: { type: PieceSymbol; color: Color; flipped?: boolean }) {
  const runs = RUNS[type];
  const fill = color === "w" ? "var(--px-white)" : "var(--px-black)";
  const edge = color === "w" ? "var(--px-black)" : "var(--px-white)";
  return (
    <svg
      viewBox="-1 -1 12 12"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={`pointer-events-none h-[86%] w-[86%] ${flipped ? "rotate-180" : ""}`}
    >
      {OUTLINE.map(([dx, dy]) =>
        runs.map((run) => (
          <rect
            key={`${dx},${dy},${run.x},${run.y}`}
            x={run.x + dx}
            y={run.y + dy}
            width={run.width}
            height={1}
            fill={edge}
          />
        )),
      )}
      {runs.map((run) => (
        <rect key={`${run.x},${run.y}`} x={run.x} y={run.y} width={run.width} height={1} fill={fill} />
      ))}
    </svg>
  );
}
