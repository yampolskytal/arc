import { useEffect, useRef, useState } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import {
  LEVELS,
  cellPoints,
  createBoard,
  dig,
  minesLeft,
  toggleFlag,
  winBonus,
  type Board,
  type Cell,
} from "./pixelMines/engine";

type Tool = "dig" | "flag";

const NUMBER_COLOURS = ["", "cyan", "green", "yellow", "orange", "pink", "violet", "red", "cyan"];
const LONG_PRESS = 380;

function describe(cell: Cell, board: Board, index: number): string {
  const where = `Row ${Math.floor(index / board.cols) + 1}, column ${(index % board.cols) + 1}`;
  if (cell.open) return `${where}: ${cell.near === 0 ? "empty" : `${cell.near} nearby`}`;
  if (board.phase === "lost" && cell.mine) return `${where}: mine`;
  return `${where}: ${cell.flag ? "flagged" : "hidden"}`;
}

/** Pixel Mines: open every safe square without digging up a mine. */
export default function PixelMines({ game: meta, score, setScore }: GameProps) {
  const boardRef = useRef<Board | null>(null);
  if (boardRef.current === null) boardRef.current = createBoard(1);
  const board = boardRef.current;
  const [, redraw] = useState(0);
  const [tool, setTool] = useState<Tool>("dig");
  const [seconds, setSeconds] = useState(0);
  const startLevel = useRef(1);
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const press = useRef<{ timer: number; index: number; fired: boolean } | null>(null);

  const running = board.laid && board.phase === "playing";
  useEffect(() => {
    if (!running) return;
    const started = Date.now() - seconds * 1000;
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(timer);
    // `seconds` is only read once, to resume from where the clock stood.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(
    () => () => {
      if (press.current) window.clearTimeout(press.current.timer);
    },
    [],
  );

  const load = (level: number, keepScore: boolean) => {
    boardRef.current = createBoard(level);
    setSeconds(0);
    if (!keepScore) {
      startLevel.current = level;
      setScore(0);
    }
    redraw((n) => n + 1);
  };

  const flag = (index: number) => {
    toggleFlag(board, index);
    redraw((n) => n + 1);
  };

  const open = (index: number) => {
    const opened = dig(board, index, Math.random);
    let gained = opened * cellPoints(board.level);
    if (board.phase === "won") gained += winBonus(board.level, seconds);
    if (gained > 0) setScore(scoreRef.current + gained);
    redraw((n) => n + 1);
  };

  const act = (index: number) => {
    const cell = board.cells[index];
    if (!cell) return;
    // Flag mode only flags hidden squares; open numbers can always be tapped.
    if (tool === "flag" && !cell.open) flag(index);
    else open(index);
  };

  const cellSize = `min(2.4rem, calc((100vw - 3.5rem) / ${board.cols}), calc(52dvh / ${board.rows}))`;
  const lastLevel = board.level >= LEVELS.length;

  return (
    <div
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          level={board.level}
          max={LEVELS.length}
          onPick={(level) => load(level, false)}
          testId="mines-level"
        />
        <span className="text-neon-red" data-testid="mines-left">
          MINES {minesLeft(board)}
        </span>
        <span className="text-neon-yellow" data-testid="mines-time">
          TIME {seconds}
        </span>
      </div>

      <div className="relative">
        <div
          role="grid"
          aria-label="Minefield"
          className="grid gap-px border-[3px] border-border bg-border select-none"
          style={{ gridTemplateColumns: `repeat(${board.cols}, ${cellSize})` }}
          onContextMenu={(event) => event.preventDefault()}
        >
          {board.cells.map((cell, index) => {
            const showMine = board.phase === "lost" && cell.mine;
            const wrongFlag = board.phase === "lost" && cell.flag && !cell.mine;
            return (
              <button
                // The board is rebuilt, never reordered, so the position is a stable key.
                // eslint-disable-next-line react/no-array-index-key
                key={index}
                type="button"
                data-testid={`mine-cell-${index}`}
                aria-label={describe(cell, board, index)}
                className={`flex touch-manipulation items-center justify-center font-term leading-none ${
                  cell.open || showMine ? "bg-ink" : "bg-secondary active:bg-ink"
                }`}
                style={{
                  height: cellSize,
                  fontSize: `calc(${cellSize} * 0.8)`,
                  color:
                    cell.open && cell.near > 0
                      ? `var(--neon-${NUMBER_COLOURS[cell.near] ?? "cyan"})`
                      : undefined,
                  boxShadow:
                    cell.open || showMine
                      ? undefined
                      : "inset 2px 2px 0 color-mix(in oklab, var(--px-white) 22%, transparent), inset -2px -2px 0 color-mix(in oklab, var(--ink) 60%, transparent)",
                  backgroundColor: index === board.hit ? "var(--neon-red)" : undefined,
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  if (press.current) window.clearTimeout(press.current.timer);
                  const held = { timer: 0, index, fired: false };
                  held.timer = window.setTimeout(() => {
                    held.fired = true;
                    if (!cell.open) flag(index);
                  }, LONG_PRESS);
                  press.current = held;
                }}
                onPointerUp={() => {
                  if (press.current) window.clearTimeout(press.current.timer);
                }}
                onPointerLeave={() => {
                  if (press.current) window.clearTimeout(press.current.timer);
                }}
                onPointerCancel={() => {
                  if (press.current) window.clearTimeout(press.current.timer);
                }}
                onClick={() => {
                  // A long press already placed a flag; don't also dig.
                  const held = press.current;
                  press.current = null;
                  if (held?.fired && held.index === index) return;
                  act(index);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  if (press.current) window.clearTimeout(press.current.timer);
                  press.current = null;
                  if (!cell.open) flag(index);
                }}
              >
                {showMine ? (
                  <span className="font-sans font-bold" style={{ fontSize: "0.7em", color: "var(--px-white)" }}>
                    ✹
                  </span>
                ) : cell.flag ? (
                  <span
                    className={`font-sans font-bold ${wrongFlag ? "text-muted-foreground line-through" : "text-neon-red"}`}
                    style={{ fontSize: "0.7em" }}
                  >
                    ⚑
                  </span>
                ) : cell.open && cell.near > 0 ? (
                  cell.near
                ) : null}
              </button>
            );
          })}
        </div>

        {board.phase !== "playing" && (
          <div
            role="status"
            className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-3 px-2 text-center"
          >
            <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
              {board.phase === "won" ? "FIELD CLEARED!" : "BOOM! GAME OVER"}
            </p>
            {board.phase === "won" ? (
              <button
                type="button"
                onClick={() => load(lastLevel ? board.level : board.level + 1, true)}
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                {lastLevel ? "Next field" : "Next level"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => load(startLevel.current, false)}
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                Play again
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3" role="group" aria-label="Tap mode">
        {(
          [
            ["dig", "Dig"],
            ["flag", "⚑ Flag"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            className="pixel-btn h-12"
            style={{
              ["--btn" as string]:
                tool === id ? (id === "dig" ? "var(--neon-cyan)" : "var(--neon-red)") : "var(--px-gray)",
            }}
            onClick={() => setTool(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="max-w-sm text-center text-xs text-muted-foreground">
        A number says how many mines touch that square. Tap to dig; switch to Flag, press and hold,
        or right-click to mark a mine. Tap a number whose mines are all flagged to open the squares
        around it. Clear a field to keep your score and move up a level; use − and + to pick one.
      </p>
    </div>
  );
}
