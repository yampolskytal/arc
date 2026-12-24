import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { GamePanel } from "./shared/GamePanel";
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

const HAND = [
  "..g.g.g....",
  "..g.g.g.g..",
  "..g.g.g.g..",
  "..ggggggg..",
  ".gggggggg..",
  "g.ggggggg..",
  "g.ggggggg..",
  ".ggggggg...",
  "..ggggg....",
  "..ggrgg....",
  "..ggggg....",
];
const ZOMBIE = [
  "...gggggg...",
  "..gggggggg..",
  "..gkkggkkg..",
  "..gwwggwwg..",
  "..gggggggg..",
  "...gkkkkg...",
  "...ggwwgg...",
  "....gggg....",
  "..nnnnnnnn..",
  ".gnnnrnnnng.",
  "ggnnnnnnnngg",
  "g.nnnnnnnn.g",
  "...nnnnnn...",
  "...kk..kk...",
  "..kkk..kkk..",
];

function OutbreakIcon({
  kind,
  className = "",
}: {
  kind: "hand" | "zombie" | "mark";
  className?: string;
}) {
  if (kind === "mark")
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={className} shapeRendering="crispEdges">
        <path
          d="M6 1h4v2h2v3h-2V4H6v2H4V3h2zM2 7h3v2H3v3h3v-2h2v4H2zM11 7h3v7H8v-4h2v2h3V9h-2zM6 6h4v4H6z"
          fill="var(--neon-yellow)"
        />
        <path d="M7 7h2v2H7z" fill="var(--ink)" />
      </svg>
    );
  const art = kind === "hand" ? HAND : ZOMBIE;
  const colours: Record<string, string> = {
    g: "var(--neon-green)",
    k: "var(--ink)",
    w: "var(--px-white)",
    n: "var(--px-gray)",
    r: "var(--neon-red)",
  };
  return (
    <svg
      viewBox={`0 0 ${art[0]?.length ?? 12} ${art.length}`}
      aria-hidden="true"
      className={className}
      shapeRendering="crispEdges"
    >
      {art.flatMap((row, y) =>
        row
          .split("")
          .flatMap((ch, x) =>
            colours[ch]
              ? [<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colours[ch]} />]
              : [],
          ),
      )}
    </svg>
  );
}

function describe(cell: Cell, board: Board, index: number): string {
  const where = `Row ${Math.floor(index / board.cols) + 1}, column ${(index % board.cols) + 1}`;
  if (cell.open) return `${where}: ${cell.near === 0 ? "empty" : `${cell.near} nearby`}`;
  if (board.phase === "lost" && cell.mine) return `${where}: zombie`;
  return `${where}: ${cell.flag ? "flagged" : "hidden"}`;
}

/** Pixel Mines: clear a zombie outbreak zone without disturbing an infected tile. */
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
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      250,
    );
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
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    boardRef.current = createBoard(level);
    setSeconds(0);
    if (!keepScore) {
      startLevel.current = level;
      setScore(0);
    }
    redraw((n) => n + 1);
  };

  const flag = (index: number) => {
    const before = board.cells[index]?.flag;
    toggleFlag(board, index);
    if (before !== board.cells[index]?.flag) playSound("rotate");
    redraw((n) => n + 1);
  };

  const open = (index: number) => {
    const opened = dig(board, index, Math.random);
    if (board.phase === "lost") playSound("blast");
    else if (opened && board.phase === "playing") playSound("tick");
    let gained = opened * cellPoints(board.level);
    if (board.phase === "won") gained += winBonus(board.level, seconds);
    if (gained > 0) setScore(scoreRef.current + gained);
    redraw((n) => n + 1);
  };

  const act = (index: number) => {
    const cell = board.cells[index];
    if (!cell || board.phase !== "playing") return;
    // Flag mode only flags hidden squares; open numbers can always be tapped.
    if (tool === "flag" && !cell.open) flag(index);
    else open(index);
  };

  const cellSize = `min(3.5rem, calc((100cqw - 18px) / ${board.cols}), calc((100cqh - 22px) / ${board.rows}))`;
  const lastLevel = board.level >= LEVELS.length;

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Numbers count nearby zombies. Dig safe ground; switch to Mark, press and hold, or
          right-click to place a biohazard sign. Tap a number with all its zombies marked to clear
          the surrounding tiles. Your first dig is safe. Secure the zone to advance; use − and + to
          pick a level.
        </p>
      }
      columns={board.cols}
      flagCell={flag}
      bindings="Arrows move · Tap / SPACE use · Hold / F flag · Tool 1/2 · Level −/+"
      enterAction={board.phase === "won" ? "continue" : undefined}
      phase={board.laid ? board.phase : "idle"}
      enter={() => {
        if (board.phase === "won") load(lastLevel ? board.level : board.level + 1, true);
        else if (board.phase === "lost") load(startLevel.current, false);
      }}
      className="pixel-panel outbreak-frame flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ ["--outbreak-accent" as string]: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm items-center justify-between gap-2 border-b border-neon-yellow/40 pb-2 font-term text-lg text-neon-yellow">
        <span>QUARANTINE ZONE</span>
        <span className="flex items-center gap-1">
          <OutbreakIcon kind="mark" className="h-5 w-5" /> BIOHAZARD
        </span>
      </div>
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          level={board.level}
          max={LEVELS.length}
          onPick={(level) => load(level, false)}
          testId="mines-level"
        />
        <span className="text-neon-red" data-testid="mines-left">
          ZOMBIES {minesLeft(board)}
        </span>
        <span className="text-neon-yellow" data-testid="mines-time">
          TIME {seconds}
        </span>
      </div>

      <div className="game-stage">
        <div className="relative">
          <div
            role="grid"
            aria-label="Zombie outbreak zone"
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
                  key={index}
                  type="button"
                  tabIndex={-1}
                  data-testid={`mine-cell-${index}`}
                  aria-label={describe(cell, board, index)}
                  className={`flex touch-manipulation items-center justify-center font-term leading-none ${
                    cell.open || showMine ? "outbreak-concrete" : "outbreak-grass active:bg-ink"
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
                    if (event.button !== 0 || board.phase !== "playing") {
                      press.current = null;
                      return;
                    }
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
                    const held = press.current;
                    if (held?.index === index) {
                      window.clearTimeout(held.timer);
                      if (held.fired) return;
                      held.fired = true;
                    }
                    if (!cell.open) flag(index);
                  }}
                >
                  {showMine ? (
                    <OutbreakIcon
                      kind={index === board.hit ? "zombie" : "hand"}
                      className={`h-4/5 w-4/5 ${index === board.hit ? "outbreak-pop" : ""}`}
                    />
                  ) : cell.flag ? (
                    <span
                      className={`flex h-full w-full items-center justify-center ${wrongFlag ? "opacity-40" : ""}`}
                    >
                      <OutbreakIcon kind="mark" className="h-4/5 w-4/5" />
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
              {board.phase === "lost" && (
                <div
                  className="outbreak-pop border-2 border-neon-red bg-ink/95 p-2"
                  data-testid="zombie-popup"
                >
                  <OutbreakIcon kind="zombie" className="h-16 w-12" />
                </div>
              )}
              <ResultTitle
                outcome={board.phase === "won" ? "win" : "loss"}
                detail={`SCORE ${score}`}
              >
                {board.phase === "won" ? "ZONE SECURED!" : "OUTBREAK! GAME OVER"}
              </ResultTitle>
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
      </div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3" role="group" aria-label="Tap mode">
        {(
          [
            ["dig", "Dig"],
            ["flag", "Mark"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            className="pixel-btn h-12"
            style={{
              ["--btn" as string]:
                tool === id
                  ? id === "dig"
                    ? "var(--neon-green)"
                    : "var(--neon-yellow)"
                  : "var(--px-gray)",
            }}
            data-key={id === "dig" ? "1" : "2"}
            onClick={() => setTool(id)}
          >
            {id === "flag" && <OutbreakIcon kind="mark" className="h-5 w-5" />}
            {label}
          </button>
        ))}
      </div>
    </GamePanel>
  );
}
