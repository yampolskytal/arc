import { playSound } from "./shared/sound";
import { ResultTitle, Milestone } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  COLS,
  MAX_START_LEVEL,
  ROWS,
  TYPES,
  createState,
  hardDrop,
  landingY,
  move,
  rotate,
  shapeOf,
  softDrop,
  step,
  type PieceType,
  type State,
} from "./tetris/engine";

type Phase = "ready" | "playing" | "over";

const CELL = 8;
const REPEAT_DELAY = 0.17;
const REPEAT_EVERY = 0.05;

/** One colour per shape, in the order of TYPES. */
const COLOUR_TOKENS = [
  "--neon-cyan",
  "--neon-yellow",
  "--neon-violet",
  "--neon-green",
  "--neon-red",
  "--neon-blue",
  "--neon-orange",
];

interface Palette {
  ink: string;
  white: string;
  gray: string;
  blocks: string[];
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: token("--ink"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    blocks: COLOUR_TOKENS.map(token),
  };
}

function block(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, p: Palette) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, CELL, CELL);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = p.white;
  ctx.fillRect(x, y, CELL, 1);
  ctx.fillRect(x, y, 1, CELL);
  ctx.fillStyle = p.ink;
  ctx.fillRect(x, y + CELL - 1, CELL, 1);
  ctx.fillRect(x + CELL - 1, y, 1, CELL);
  ctx.globalAlpha = 1;
}

function draw(ctx: CanvasRenderingContext2D, state: State, p: Palette, showPiece: boolean) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = p.gray;
  for (let c = 1; c < COLS; c += 1) ctx.fillRect(c * CELL, 0, 1, ROWS * CELL);
  for (let r = 1; r < ROWS; r += 1) ctx.fillRect(0, r * CELL, COLS * CELL, 1);
  ctx.globalAlpha = 1;

  state.board.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell) block(ctx, c * CELL, r * CELL, p.blocks[cell - 1] ?? p.white, p);
    }),
  );
  if (!showPiece) return;

  const { piece } = state;
  const colour = p.blocks[TYPES.indexOf(piece.type)] ?? p.white;
  const ghost = landingY(state);
  piece.shape.forEach((row, r) =>
    row.forEach((filled, c) => {
      if (!filled) return;
      const x = (piece.x + c) * CELL;
      // Outline of where the piece will land.
      if (ghost !== piece.y) {
        const gy = (ghost + r) * CELL;
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = colour;
        ctx.fillRect(x, gy, CELL, 1);
        ctx.fillRect(x, gy + CELL - 1, CELL, 1);
        ctx.fillRect(x, gy, 1, CELL);
        ctx.fillRect(x + CELL - 1, gy, 1, CELL);
        ctx.globalAlpha = 1;
      }
      if (piece.y + r >= 0) block(ctx, x, (piece.y + r) * CELL, colour, p);
    }),
  );
}

function drawNext(ctx: CanvasRenderingContext2D, type: PieceType, p: Palette) {
  const size = 4 * CELL;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, size, size);
  const shape = shapeOf(type);
  const filledRows = shape.filter((row) => row.some(Boolean)).length;
  const firstRow = shape.findIndex((row) => row.some(Boolean));
  const offX = Math.floor((size - shape.length * CELL) / 2);
  const offY = Math.floor((size - filledRows * CELL) / 2) - firstRow * CELL;
  const colour = p.blocks[TYPES.indexOf(type)] ?? p.white;
  shape.forEach((row, r) =>
    row.forEach((filled, c) => {
      if (filled) block(ctx, offX + c * CELL, offY + r * CELL, colour, p);
    }),
  );
}

interface Hud {
  level: number;
  lines: number;
  rows: number[];
  phase: Phase;
}

type Hold = "left" | "right" | "down";

/** Tetris: stack the falling blocks and clear full lines. */
export default function Tetris({ game: meta, score, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const startLevel = useRef(1);
  /** Held controls, with the seconds left until each repeats. */
  const held = useRef<Partial<Record<Hold, number>>>({});
  const [hud, setHud] = useState<Hud>({ level: 1, lines: 0, rows: [], phase: "ready" });

  const startAt = (level: number, play: boolean) => {
    startLevel.current = level;
    stateRef.current = createState(level);
    started.current = play;
    held.current = {};
    setScore(0);
  };

  const act = (key: Hold) => {
    const state = stateRef.current;
    if (!state) return;
    if (key === "down" ? softDrop(state) : move(state, key === "left" ? -1 : 1)) playSound("tick");
  };

  const press = (key: Hold) => {
    if (stateRef.current?.phase === "over") return;
    started.current = true;
    act(key);
    held.current[key] = REPEAT_DELAY;
  };
  const lift = (key: Hold) => {
    delete held.current[key];
  };
  const turn = (dir: 1 | -1 = 1) => {
    started.current = true;
    if (stateRef.current && rotate(stateRef.current, dir)) playSound("rotate");
  };
  function withLockSound(state: State, action: () => void) {
    const { piece, lines } = state;
    action();
    if (piece === state.piece || state.phase === "over") return;
    const count = state.lines - lines;
    playSound(count === 4 ? "award" : count > 1 ? "clear" : count ? "power" : "lock");
  }
  const slam = () => {
    if (!started.current) {
      started.current = true;
      return;
    }
    const state = stateRef.current;
    if (state) withLockSound(state, () => hardDrop(state));
  };

  // Keep the newest handlers reachable from the long-lived loop and key listener.
  const controls = useRef({ act, press, lift, turn, slam });
  controls.current = { act, press, lift, turn, slam };

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const nextCtx = nextRef.current?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const palette = readPalette();
    let last = performance.now();
    let frame = 0;
    let shown = "";
    let shownNext = "";
    let sentScore = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const state = stateRef.current;
      if (!state) return;

      if (started.current && state.phase !== "over") {
        for (const key of ["left", "right", "down"] as const) {
          const left = held.current[key];
          if (left === undefined) continue;
          let wait = left - dt;
          while (wait <= 0) {
            controls.current.act(key);
            wait += REPEAT_EVERY;
          }
          held.current[key] = wait;
        }
        withLockSound(state, () => step(state, dt));
      }
      if (state.score !== sentScore) {
        sentScore = state.score;
        setScore(state.score);
      }

      draw(ctx, state, palette, state.phase === "playing");
      if (nextCtx && state.next !== shownNext) {
        shownNext = state.next;
        drawNext(nextCtx, state.next, palette);
      }
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.level}|${state.lines}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ level: state.level, lines: state.lines, rows: state.lastClear, phase });
      }
    };
    frame = requestAnimationFrame(tick);

    const HOLD_KEYS: Record<string, Hold> = {
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
      arrowdown: "down",
      s: "down",
    };
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const down = event.type === "keydown";
      const holdKey = HOLD_KEYS[key];
      if (holdKey) {
        event.preventDefault();
        if (!down) controls.current.lift(holdKey);
        else if (!event.repeat) controls.current.press(holdKey);
        return;
      }
      if (!down || event.repeat) return;
      if (key === "arrowup" || key === "w" || key === "x") {
        event.preventDefault();
        controls.current.turn(1);
      } else if (key === "z") {
        event.preventDefault();
        controls.current.turn(-1);
      } else if (key === " ") {
        event.preventDefault();
        controls.current.slam();
      }
    };
    const onBlur = () => {
      held.current = {};
    };
    keyboard.current = { down: onKey, up: onKey, release: onBlur };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  const holdButton = (key: Hold, label: string, text: string) => (
    <button
      type="button"
      aria-label={label}
      className="pixel-btn h-14 touch-none px-0 select-none"
      style={{ ["--btn" as string]: "var(--neon-cyan)" }}
      onPointerDown={(event) => {
        capturePointer(event);
        press(key);
      }}
      onPointerUp={() => lift(key)}
      onPointerCancel={() => lift(key)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="font-sans text-xl font-bold">{text}</span>
    </button>
  );

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Fill a row to clear it: 100, 300, 500 or 800 for 1 to 4 rows at once, times the level. Tap
          the board or ↻ to rotate, hold ◀ ▶ ▼ to slide, DROP to slam down. Keys: arrows, Z/X,
          space. Use − and + to start on a faster level.
        </p>
      }
      controls={keyboard}
      bindings="← → / A D move · ↓ / S soft drop · SPACE hard drop · ↑ W X / Z rotate · Tap pad · Level −/+"
      phase={hud.phase}
      enter={() => startAt(startLevel.current, true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          level={hud.level}
          max={MAX_START_LEVEL}
          onPick={(level) => startAt(level, false)}
          testId="tetris-level"
        />
        <span data-testid="tetris-lines">LINES {hud.lines}</span>
        <span className="flex items-center gap-2">
          NEXT
          <canvas
            ref={nextRef}
            width={4 * CELL}
            height={4 * CELL}
            aria-label="Next piece"
            className="h-10 w-10 border-2 border-border"
            style={{ imageRendering: "pixelated" }}
          />
        </span>
      </div>

      <div className="game-stage">
        <div className="relative" style={{ width: `min(100%, calc(100cqh * ${COLS} / ${ROWS}))` }}>
          <canvas
            ref={canvasRef}
            width={COLS * CELL}
            height={ROWS * CELL}
            aria-label="Tetris board. Tap to rotate the piece."
            className="block h-auto w-full touch-none border-[3px] border-border select-none"
            style={{ imageRendering: "pixelated", aspectRatio: `${COLS} / ${ROWS}` }}
            onPointerDown={() => turn(1)}
          />
          {hud.phase === "playing" && hud.rows.length > 0 && (
            <div
              key={hud.lines}
              className="pointer-events-none absolute inset-[3px] overflow-hidden"
              data-clear={hud.rows.length}
            >
              {hud.rows.map((row) => (
                <span
                  key={row}
                  className="arc-clear-row"
                  style={{ top: `${(row * 100) / ROWS}%`, height: `${100 / ROWS}%` }}
                />
              ))}
              <Milestone quick>
                {["", "LINE CLEAR!", "DOUBLE!", "TRIPLE!", "TETRIS!"][hud.rows.length]}
              </Milestone>
            </div>
          )}
          {hud.phase !== "playing" && (
            <div
              role="status"
              className={`absolute inset-x-0 top-[38%] flex flex-col items-center gap-3 px-2 text-center ${
                hud.phase === "ready" ? "pointer-events-none" : ""
              }`}
            >
              {hud.phase === "ready" ? (
                <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                  Press a button to start
                </p>
              ) : (
                <>
                  <ResultTitle outcome="loss" detail={`SCORE ${score}`}>
                    GAME OVER
                  </ResultTitle>
                  <button
                    type="button"
                    onClick={() => startAt(startLevel.current, true)}
                    className="pixel-btn"
                    style={{ ["--btn" as string]: "var(--neon-green)" }}
                  >
                    Play again
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid w-full max-w-sm grid-cols-[1fr_1fr_1fr_1fr_1.5fr] gap-2">
        {holdButton("left", "Move left", "◀")}
        {holdButton("right", "Move right", "▶")}
        <button
          type="button"
          aria-label="Rotate"
          className="pixel-btn h-14 touch-none px-0 select-none"
          style={{ ["--btn" as string]: "var(--neon-yellow)" }}
          onPointerDown={() => turn(1)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="font-sans text-xl font-bold">↻</span>
        </button>
        {holdButton("down", "Move down", "▼")}
        <button
          type="button"
          aria-label="Drop"
          className="pixel-btn h-14 touch-none px-0 select-none"
          style={{ ["--btn" as string]: "var(--neon-pink)" }}
          onPointerDown={slam}
          onContextMenu={(event) => event.preventDefault()}
        >
          DROP
        </button>
      </div>
    </GamePanel>
  );
}
