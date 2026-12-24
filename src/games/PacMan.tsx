import { playSound } from "./shared/sound";
import { ResultTitle, Milestone } from "./shared/Celebration";
import { mouth } from "./pacMan/mouth";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  COLS,
  DOWN,
  LEFT,
  MAZE,
  RIGHT,
  ROWS,
  UP,
  cellAt,
  createState,
  position,
  step,
  type State,
} from "./pacMan/engine";

type Phase = "ready" | "playing" | "pause" | "over";

const TILE = 8;
const SWIPE = 14;
/** Highest level the player can jump straight to. */
const MAX_START_LEVEL = 8;

const GHOST = ["..xxx..", ".xxxxx.", "xwwxwwx", "xwkxwkx", "xxxxxxx", "xxxxxxx", "x.x.x.x"];
const GHOST_SCARED = ["..xxx..", ".xxxxx.", "xxxxxxx", "xwxxxwx", "xxxxxxx", "xwxwxwx", "x.x.x.x"];

interface Palette {
  ink: string;
  white: string;
  wall: string;
  pac: string;
  door: string;
  ghosts: string[];
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: token("--ink"),
    white: token("--px-white"),
    wall: token("--neon-blue"),
    pac: token("--neon-yellow"),
    door: token("--neon-pink"),
    ghosts: [
      token("--neon-red"),
      token("--neon-pink"),
      token("--neon-cyan"),
      token("--neon-orange"),
    ],
  };
}

/** The walls never change, so they are painted once. */
function paintMaze(p: Palette): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const wallAt = (c: number, r: number) => (MAZE[r]?.charAt(c) ?? "#") === "#";
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const ch = MAZE[r]?.charAt(c);
      const x = c * TILE;
      const y = r * TILE;
      if (ch === "-") {
        ctx.fillStyle = p.door;
        ctx.fillRect(x, y + 3, TILE, 2);
      }
      if (ch !== "#") continue;
      ctx.fillStyle = p.wall;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.globalAlpha = 1;
      if (r > 0 && !wallAt(c, r - 1)) ctx.fillRect(x, y, TILE, 1);
      if (r < ROWS - 1 && !wallAt(c, r + 1)) ctx.fillRect(x, y + TILE - 1, TILE, 1);
      if (c > 0 && !wallAt(c - 1, r)) ctx.fillRect(x, y, 1, TILE);
      if (c < COLS - 1 && !wallAt(c + 1, r)) ctx.fillRect(x + TILE - 1, y, 1, TILE);
    }
  }
  return canvas;
}

function sprite(
  ctx: CanvasRenderingContext2D,
  art: readonly string[],
  x: number,
  y: number,
  colors: Record<string, string>,
  facing = RIGHT,
) {
  const left = Math.round(x * TILE);
  const top = Math.round(y * TILE);
  for (let sy = 0; sy < 7; sy += 1) {
    for (let sx = 0; sx < 7; sx += 1) {
      // The art faces right; turn it for the other directions.
      const ch =
        facing === LEFT
          ? art[sy]?.charAt(6 - sx)
          : facing === DOWN
            ? art[sx]?.charAt(sy)
            : facing === UP
              ? art[sx]?.charAt(6 - sy)
              : art[sy]?.charAt(sx);
      const color = ch ? colors[ch] : undefined;
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(left + sx, top + sy, 1, 1);
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, maze: HTMLCanvasElement, state: State, p: Palette) {
  ctx.drawImage(maze, 0, 0);

  const blink = Math.floor(state.clock * 4) % 2 === 0;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const ch = cellAt(state, c, r);
      if (ch === ".") {
        ctx.fillStyle = p.white;
        ctx.fillRect(c * TILE + 3, r * TILE + 3, 2, 2);
      } else if (ch === "o" && blink) {
        ctx.fillStyle = p.pac;
        ctx.fillRect(c * TILE + 2, r * TILE + 1, 4, 6);
        ctx.fillRect(c * TILE + 1, r * TILE + 2, 6, 4);
      }
    }
  }

  if (state.phase !== "over") {
    const at = position(state.pac);
    const pose = mouth(state.pac, state.clock);
    sprite(ctx, pose.rows, at.x, at.y, { x: p.pac }, pose.face);
  }

  for (const ghost of state.ghosts) {
    const at = position(ghost);
    if (ghost.state === "eaten") {
      sprite(ctx, GHOST, at.x, at.y, { w: p.white, k: p.ink });
    } else if (ghost.scared) {
      const ending = state.fright < 1.6 && Math.floor(state.clock * 6) % 2 === 0;
      sprite(ctx, GHOST_SCARED, at.x, at.y, {
        x: ending ? p.white : p.wall,
        w: ending ? p.wall : p.white,
      });
    } else {
      sprite(ctx, GHOST, at.x, at.y, {
        x: p.ghosts[ghost.id] ?? p.white,
        w: p.white,
        k: p.ink,
      });
    }
  }
}

interface Hud {
  level: number;
  lives: number;
  phase: Phase;
}

const PAD = [
  { dir: UP, label: "Up", text: "▲", place: "col-start-2" },
  { dir: LEFT, label: "Left", text: "◀", place: "col-start-1 row-start-2" },
  { dir: DOWN, label: "Down", text: "▼", place: "col-start-2 row-start-2" },
  { dir: RIGHT, label: "Right", text: "▶", place: "col-start-3 row-start-2" },
] as const;

const KEYS: Record<string, number> = {
  arrowup: UP,
  w: UP,
  arrowleft: LEFT,
  a: LEFT,
  arrowdown: DOWN,
  s: DOWN,
  arrowright: RIGHT,
  d: RIGHT,
};

/** Pac-Man: clear the maze of dots, dodge the ghosts, turn the tables with power pellets. */
export default function PacMan({ game: meta, score, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const [event, setEvent] = useState<{ label: string; id: number } | null>(null);
  const started = useRef(false);
  const startLevel = useRef(1);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const [hud, setHud] = useState<Hud>({ level: 1, lives: 3, phase: "ready" });

  const turn = (dir: number) => {
    const state = stateRef.current;
    if (!state || state.phase === "over") return;
    state.pac.want = dir;
    started.current = true;
  };

  const startAt = (level: number, play: boolean) => {
    swipe.current = null;
    startLevel.current = level;
    stateRef.current = createState(level);
    setEvent(null);
    started.current = play;
    setScore(0);
  };

  const onSwipeMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = swipe.current;
    if (!from || from.id !== event.pointerId) return;
    const mx = event.clientX - from.x;
    const my = event.clientY - from.y;
    if (Math.abs(mx) < SWIPE && Math.abs(my) < SWIPE) return;
    turn(Math.abs(mx) > Math.abs(my) ? (mx > 0 ? RIGHT : LEFT) : my > 0 ? DOWN : UP);
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const palette = readPalette();
    const maze = paintMaze(palette);
    let last = performance.now();
    let frame = 0;
    let shown = "";
    let sentScore = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const state = stateRef.current;
      if (!state) return;

      if (started.current) {
        const { level, fright, combo, score, lives } = state;
        step(state, dt, Math.random);
        const label =
          state.level > level
            ? "MAZE CLEAR!"
            : state.combo > combo
              ? "GHOST!"
              : state.fright > fright
                ? "POWER!"
                : "";
        if (state.lives < lives) playSound("hit");
        else if (label)
          playSound(label === "POWER!" ? "power" : label === "GHOST!" ? "ghost" : "award");
        else if (state.score > score) playSound("pellet");
        if (label) setEvent({ label, id: state.score });
      }
      if (state.score !== sentScore) {
        sentScore = state.score;
        setScore(state.score);
      }

      draw(ctx, maze, state, palette);
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.level}|${state.lives}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ level: state.level, lives: state.lives, phase });
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      const dir = KEYS[event.key.toLowerCase()];
      if (dir === undefined) return;
      event.preventDefault();
      turn(dir);
    };
    keyboard.current = { down: onKey };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Eat every dot. A big pellet scares the ghosts so you can eat them for 200, 400, 800 and
          1600. Swipe on the maze, use the arrow pad, or the arrow keys / WASD. Use − and + to jump
          to a harder level.
        </p>
      }
      controls={keyboard}
      bindings="Swipe / pad / arrows / WASD move · Level −/+"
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
          testId="pacman-level"
        />
        <span
          className="text-neon-yellow"
          aria-label={`${hud.lives} lives`}
          data-testid="pacman-lives"
        >
          {"●".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
      </div>

      <div className="game-stage">
        <div className="relative" style={{ width: `min(100%, calc(100cqh * ${COLS} / ${ROWS}))` }}>
          {event && hud.phase !== "over" && (
            <Milestone key={event.id} quick={event.label === "POWER!" || event.label === "GHOST!"}>
              {event.label}
            </Milestone>
          )}
          <canvas
            ref={canvasRef}
            width={COLS * TILE}
            height={ROWS * TILE}
            aria-label="Pac-Man maze. Swipe to steer."
            className="block h-auto w-full touch-none border-[3px] border-border select-none"
            style={{ imageRendering: "pixelated", aspectRatio: `${COLS} / ${ROWS}` }}
            onPointerDown={(event) => {
              if (swipe.current) return;
              capturePointer(event);
              swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            }}
            onPointerMove={onSwipeMove}
            onPointerUp={(pointer) => {
              if (swipe.current?.id === pointer.pointerId) swipe.current = null;
            }}
            onPointerCancel={(pointer) => {
              if (swipe.current?.id === pointer.pointerId) swipe.current = null;
            }}
          />
          {(hud.phase === "ready" || hud.phase === "over") && (
            <div
              role="status"
              className={`absolute inset-x-0 top-[52%] flex flex-col items-center gap-3 px-2 text-center ${
                hud.phase === "ready" ? "pointer-events-none" : ""
              }`}
            >
              {hud.phase === "ready" ? (
                <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                  Swipe or press an arrow to start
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

      <div className="grid grid-cols-[4.5rem_4.5rem_4.5rem] grid-rows-2 gap-2">
        {PAD.map((key) => (
          <button
            key={key.label}
            type="button"
            aria-label={key.label}
            className={`pixel-btn h-12 touch-none select-none ${key.place}`}
            style={{ ["--btn" as string]: "var(--neon-yellow)" }}
            onPointerDown={() => turn(key.dir)}
            onClick={(event) => {
              if (event.detail === 0) turn(key.dir);
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span className="font-sans text-lg font-bold">{key.text}</span>
          </button>
        ))}
      </div>
    </GamePanel>
  );
}
