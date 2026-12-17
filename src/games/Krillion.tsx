import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./types";
import {
  BALL,
  POINTS_PER_BLOCK,
  cellAt,
  createWorld,
  resetBall,
  step,
  type World,
} from "./krillion/engine";
import { COLS, LEVELS, ROWS, type BallColor } from "./krillion/levels";

type Phase = "ready" | "playing" | "clear" | "over";

const CELL = 16;
const START_LIVES = 3;
const LEVEL_SECONDS = 60;
const CLEAR_BONUS = 100;
const BONUS_PER_SECOND = 5;

const BALL_ART = ["..xxxx..", ".xxxxxx.", "xxwxxxxx", "xwxxxxxx", "xxxxxxxx", "xxxxxxxx", ".xxxxxx.", "..xxxx.."];
const SKULL_ART = [".wwwwww.", "wwwwwwww", "w..ww..w", "w..ww..w", "wwwwwwww", ".www.ww.", ".wwwwww.", ".w.ww.w."];

interface Game {
  world: World;
  level: number;
  lives: number;
  score: number;
  timeLeft: number;
  phase: Phase;
  wait: number;
}

interface Hud {
  level: number;
  lives: number;
  bonus: number;
  phase: Phase;
  color: BallColor;
}

function levelAt(index: number) {
  const level = LEVELS[index % LEVELS.length];
  if (!level) throw new Error("Krillion has no levels");
  return level;
}

function newGame(): Game {
  return {
    world: createWorld(levelAt(0)),
    level: 0,
    lives: START_LIVES,
    score: 0,
    timeLeft: LEVEL_SECONDS,
    phase: "ready",
    wait: 0,
  };
}

function bonusOf(game: Game): number {
  return CLEAR_BONUS + Math.ceil(game.timeLeft) * BONUS_PER_SECOND;
}

function hudOf(game: Game): Hud {
  return {
    level: game.level + 1,
    lives: game.lives,
    bonus: bonusOf(game),
    phase: game.phase,
    color: game.world.ball.color,
  };
}

interface Palette {
  r: string;
  g: string;
  b: string;
  y: string;
  white: string;
  gray: string;
  black: string;
  ink: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    r: token("--neon-red"),
    g: token("--neon-green"),
    b: token("--neon-blue"),
    y: token("--neon-yellow"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    black: token("--px-black"),
    ink: token("--ink"),
  };
}

function drawArt(
  ctx: CanvasRenderingContext2D,
  art: readonly string[],
  x: number,
  y: number,
  scale: number,
  colors: Record<string, string>,
) {
  art.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = colors[row.charAt(rx)];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + rx * scale, y + ry * scale, scale, scale);
    }
  });
}

function draw(ctx: CanvasRenderingContext2D, game: Game, p: Palette) {
  const { world } = game;
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

  for (let r = 0; r < world.rows; r += 1) {
    for (let c = 0; c < world.cols; c += 1) {
      const ch = cellAt(world, c, r);
      if (ch === ".") continue;
      const x = c * CELL;
      const y = r * CELL;
      if (ch === "#") {
        ctx.fillStyle = p.gray;
        ctx.fillRect(x, y, CELL, CELL);
        ctx.fillStyle = p.ink;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x, y + 7, CELL, 1);
        ctx.fillRect(x, y + 15, CELL, 1);
        ctx.fillRect(x + 7, y, 1, 7);
        ctx.fillRect(x + 3, y + 8, 1, 7);
        ctx.fillRect(x + 11, y + 8, 1, 7);
        ctx.globalAlpha = 1;
      } else if (ch === "x") {
        ctx.fillStyle = p.r;
        ctx.fillRect(x, y, CELL, CELL);
        ctx.fillStyle = p.black;
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        drawArt(ctx, SKULL_ART, x + 4, y + 4, 1, { w: p.white });
      } else if (ch === "r" || ch === "g" || ch === "b" || ch === "y") {
        ctx.fillStyle = p[ch];
        ctx.fillRect(x, y, CELL, CELL);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = p.white;
        ctx.fillRect(x, y, CELL, 2);
        ctx.fillRect(x, y, 2, CELL);
        ctx.fillStyle = p.ink;
        ctx.fillRect(x, y + CELL - 2, CELL, 2);
        ctx.fillRect(x + CELL - 2, y, 2, CELL);
        ctx.globalAlpha = 1;
      } else {
        // Paint block: dark tile with a splat of its colour.
        const color = p[ch.toLowerCase() as BallColor];
        ctx.fillStyle = color;
        ctx.fillRect(x, y, CELL, CELL);
        ctx.fillStyle = p.black;
        ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
        ctx.fillStyle = color;
        ctx.fillRect(x + 6, y + 4, 4, 8);
        ctx.fillRect(x + 4, y + 6, 8, 4);
        ctx.fillStyle = p.white;
        ctx.fillRect(x + 7, y + 7, 2, 2);
      }
    }
  }

  if (game.phase !== "over") {
    const { ball } = world;
    drawArt(ctx, BALL_ART, Math.round(ball.x * CELL), Math.round(ball.y * CELL), (BALL * CELL) / 8, {
      x: p[ball.color],
      w: p.white,
    });
  }
}

const COLOR_NAME: Record<BallColor, string> = { r: "red", g: "green", b: "blue", y: "yellow" };

/** Krillion: the ball bounces by itself; steer it into blocks of its own colour. */
export default function Krillion({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  if (gameRef.current === null) gameRef.current = newGame();
  const steer = useRef({ left: false, right: false });
  const [hud, setHud] = useState<Hud>(() => hudOf(newGame()));

  const launch = () => {
    const game = gameRef.current;
    if (game && game.phase === "ready") game.phase = "playing";
  };

  const playAgain = () => {
    gameRef.current = newGame();
    setScore(0);
  };

  const hold = (side: "left" | "right", down: boolean) => {
    steer.current[side] = down;
    if (down) launch();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const palette = readPalette();
    let last = performance.now();
    let frame = 0;
    let shown = "";

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const game = gameRef.current;
      if (!game) return;

      if (game.phase === "playing") {
        game.timeLeft = Math.max(0, game.timeLeft - dt);
        const lap = Math.floor(game.level / LEVELS.length);
        const input = (steer.current.right ? 1 : 0) - (steer.current.left ? 1 : 0);
        const result = step(game.world, dt, input, Math.min(1.6, 1 + lap * 0.15));
        if (result.destroyed > 0) {
          game.score += result.destroyed * POINTS_PER_BLOCK;
          setScore(game.score);
        }
        if (result.died) {
          game.lives -= 1;
          if (game.lives <= 0) {
            game.phase = "over";
          } else {
            resetBall(game.world);
            game.phase = "ready";
          }
        } else if (game.world.remaining === 0) {
          game.score += bonusOf(game);
          setScore(game.score);
          game.phase = "clear";
          game.wait = 1.6;
        }
      } else if (game.phase === "clear") {
        game.wait -= dt;
        if (game.wait <= 0) {
          game.level += 1;
          game.world = createWorld(levelAt(game.level));
          game.timeLeft = LEVEL_SECONDS;
          game.phase = "ready";
        }
      }

      draw(ctx, game, palette);
      const next = hudOf(game);
      const key = `${next.level}|${next.lives}|${next.bonus}|${next.phase}|${next.color}`;
      if (key !== shown) {
        shown = key;
        setHud(next);
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const down = event.type === "keydown";
      const key = event.key.toLowerCase();
      if (key === "arrowleft" || key === "a") {
        steer.current.left = down;
      } else if (key === "arrowright" || key === "d") {
        steer.current.right = down;
      } else if (key !== " " && key !== "arrowup") {
        return;
      } else if (target?.tagName === "BUTTON") {
        return;
      }
      event.preventDefault();
      if (down) {
        const game = gameRef.current;
        if (game && game.phase === "ready") game.phase = "playing";
      }
    };
    const release = () => {
      steer.current.left = false;
      steer.current.right = false;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, [setScore]);

  const overlay =
    hud.phase === "ready"
      ? { title: "", text: `Level ${hud.level}: tap or press ◀ ▶ to start` }
      : hud.phase === "clear"
        ? { title: "LEVEL CLEAR!", text: "Bonus added" }
        : hud.phase === "over"
          ? { title: "GAME OVER", text: "" }
          : null;

  return (
    <div
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm items-center justify-between gap-2 font-term text-xl leading-none">
        <span data-testid="krillion-level">LEVEL {hud.level}</span>
        <span className="text-neon-red" aria-label={`${hud.lives} lives`} data-testid="krillion-lives">
          {"♥".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
        <span className="text-neon-yellow">BONUS {hud.bonus}</span>
      </div>

      <div className="relative" style={{ width: "min(100%, calc(48dvh * 11 / 14))" }}>
        <canvas
          ref={canvasRef}
          width={COLS * CELL}
          height={ROWS * CELL}
          aria-label={`Krillion playfield. Your ball is ${COLOR_NAME[hud.color]}.`}
          className="block h-auto w-full touch-none border-[3px] border-border select-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${COLS} / ${ROWS}` }}
          onPointerDown={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            event.currentTarget.setPointerCapture(event.pointerId);
            hold(event.clientX < box.left + box.width / 2 ? "left" : "right", true);
          }}
          onPointerUp={() => {
            hold("left", false);
            hold("right", false);
          }}
          onPointerCancel={() => {
            hold("left", false);
            hold("right", false);
          }}
        />
        {overlay && (
          <div
            role="status"
            className={`absolute inset-x-0 flex flex-col items-center gap-3 px-2 text-center ${
              hud.phase === "ready" ? "pointer-events-none bottom-[2%]" : "top-1/3"
            }`}
          >
            {overlay.title && (
              <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
                {overlay.title}
              </p>
            )}
            {overlay.text && (
              <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                {overlay.text}
              </p>
            )}
            {hud.phase === "over" && (
              <button
                type="button"
                onClick={playAgain}
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                Play again
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={side === "left" ? "Steer left" : "Steer right"}
            className="pixel-btn h-16 touch-none text-xl select-none"
            style={{ ["--btn" as string]: "var(--neon-cyan)" }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              hold(side, true);
            }}
            onPointerUp={() => hold(side, false)}
            onPointerCancel={() => hold(side, false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span className="font-sans font-bold">{side === "left" ? "◀" : "▶"}</span>
          </button>
        ))}
      </div>

      <p className="max-w-sm text-center text-xs text-muted-foreground">
        The ball bounces by itself. Steer it into blocks of its own colour, hit a paint block to
        change colour, and stay away from skulls. Clear a level fast for a bigger bonus.
      </p>
    </div>
  );
}
