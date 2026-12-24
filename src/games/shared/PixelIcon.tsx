import { COSTUME } from "./sprites";

const PALETTE: Record<string, string> = {
  ...COSTUME,
  w: "var(--px-white)",
  n: "var(--px-gray)",
  k: "var(--px-black)",
  r: "var(--neon-red)",
  o: "var(--neon-orange)",
  y: "var(--neon-yellow)",
  g: "var(--neon-green)",
  c: "var(--neon-cyan)",
  b: "var(--neon-blue)",
  v: "var(--neon-violet)",
  p: "var(--neon-pink)",
};

interface Run {
  x: number;
  y: number;
  width: number;
  fill: string;
}

function toRuns(grid: readonly string[]): Run[] {
  const runs: Run[] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row.charAt(x);
      const fill = PALETTE[ch];
      let end = x + 1;
      while (end < row.length && row.charAt(end) === ch) end += 1;
      if (fill) runs.push({ x, y, width: end - x, fill });
      x = end;
    }
  });
  return runs;
}

/** Draws a pixel grid as a crisp, square SVG. */
export function PixelIcon({
  grid,
  className,
  title,
}: {
  grid: readonly string[];
  className?: string;
  title?: string;
}) {
  const height = grid.length;
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  const size = Math.max(width, height, 1);
  const dx = (size - width) / 2;
  const dy = (size - height) / 2;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {toRuns(grid).map((run) => (
        <rect
          key={`${run.x}-${run.y}`}
          x={run.x + dx}
          y={run.y + dy}
          width={run.width}
          height={1}
          fill={run.fill}
        />
      ))}
    </svg>
  );
}
