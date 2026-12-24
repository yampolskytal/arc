import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  BALL,
  BRICK_H,
  BRICK_W,
  H,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  POINTS_PER_BRICK,
  TOP,
  W,
  cellAt,
  clampPaddle,
  createWorld,
  launch,
  step,
  type World,
} from "./brickBlaster/engine";
import { LEVELS, type BlockColor } from "./brickBlaster/levels";

type Phase = "ready" | "playing" | "clear" | "over";

const START_LIVES = 3;
const LEVEL_SECONDS = 90;
const CLEAR_BONUS = 100;
const BONUS_PER_SECOND = 5;
const KEY_SPEED = 190;
const SERVE_DELAY = 0.7;

interface Game {
  world: World;
  /** 0-based; past the last level they repeat, faster. */
  level: number;
  lives: number;
  score: number;
  timeLeft: number;
  phase: Phase;
  wait: number;
  serve: number;
}

interface Hud {
  level: number;
  lives: number;
  bonus: number;
  phase: Phase;
  color: BlockColor;
}

function worldFor(index: number): World {
  const level = LEVELS[index % LEVELS.length];
  if (!level) throw new Error("Brick Blaster has no levels");
  return createWorld(level, Math.min(1.7, 1 + index * 0.05));
}

function newGame(level: number): Game {
  return {
    world: worldFor(level),
    level,
    lives: START_LIVES,
    score: 0,
    timeLeft: LEVEL_SECONDS,
    phase: "ready",
    wait: 0,
    serve: SERVE_DELAY,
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
  c: string;
  p: string;
  y: string;
  v: string;
  white: string;
  gray: string;
  black: string;
  ink: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    c: token("--neon-cyan"),
    p: token("--neon-pink"),
    y: token("--neon-yellow"),
    v: token("--neon-violet"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    black: token("--px-black"),
    ink: token("--ink"),
  };
}

function draw(ctx: CanvasRenderingContext2D, game: Game, p: Palette) {
  const { world } = game;
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, W, H);

  for (let r = 0; r < world.rows; r += 1) {
    for (let c = 0; c < world.cols; c += 1) {
      const ch = cellAt(world, c, r);
      if (ch === ".") continue;
      const x = c * BRICK_W;
      const y = TOP + r * BRICK_H;
      if (ch === "#") {
        ctx.fillStyle = p.gray;
        ctx.fillRect(x, y, BRICK_W, BRICK_H);
        ctx.fillStyle = p.ink;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x, y + 3, BRICK_W, 1);
        ctx.fillRect(x, y + 7, BRICK_W, 1);
        ctx.fillRect(x + 7, y, 1, 3);
        ctx.fillRect(x + 3, y + 4, 1, 3);
        ctx.fillRect(x + 11, y + 4, 1, 3);
        ctx.globalAlpha = 1;
      } else if (ch === "c" || ch === "p" || ch === "y" || ch === "v") {
        ctx.fillStyle = p[ch];
        ctx.fillRect(x, y, BRICK_W, BRICK_H);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = p.white;
        ctx.fillRect(x, y, BRICK_W, 1);
        ctx.fillRect(x, y, 1, BRICK_H);
        ctx.fillStyle = p.ink;
        ctx.fillRect(x, y + BRICK_H - 1, BRICK_W, 1);
        ctx.fillRect(x + BRICK_W - 1, y, 1, BRICK_H);
        ctx.globalAlpha = 1;
      } else {
        // Paint brick: dark tile with a drop of its colour.
        const color = p[ch.toLowerCase() as BlockColor];
        ctx.fillStyle = color;
        ctx.fillRect(x, y, BRICK_W, BRICK_H);
        ctx.fillStyle = p.black;
        ctx.fillRect(x + 1, y + 1, BRICK_W - 2, BRICK_H - 2);
        ctx.fillStyle = color;
        ctx.fillRect(x + 5, y + 2, 6, 4);
        ctx.fillStyle = p.white;
        ctx.fillRect(x + 7, y + 3, 2, 2);
      }
    }
  }

  const color = p[world.ball.color];
  // The paddle wears the ball's colour so it is easy to read at a glance.
  const px = Math.round(world.paddleX - PADDLE_W / 2);
  ctx.fillStyle = color;
  ctx.fillRect(px + 1, PADDLE_Y, PADDLE_W - 2, PADDLE_H);
  ctx.fillRect(px, PADDLE_Y + 1, PADDLE_W, PADDLE_H - 2);
  ctx.fillStyle = p.white;
  ctx.globalAlpha = 0.6;
  ctx.fillRect(px + 2, PADDLE_Y, PADDLE_W - 4, 1);
  ctx.globalAlpha = 1;

  if (game.phase !== "over") {
    const bx = Math.round(world.ball.x);
    const by = Math.round(world.ball.y);
    ctx.fillStyle = color;
    ctx.fillRect(bx + 1, by, BALL - 2, BALL);
    ctx.fillRect(bx, by + 1, BALL, BALL - 2);
    ctx.fillStyle = p.white;
    ctx.fillRect(bx + 1, by + 1, 2, 2);
  }
}

const COLOR_NAME: Record<BlockColor, string> = { c: "cyan", p: "pink", y: "yellow", v: "violet" };

/** Brick Blaster: bounce the ball off your paddle into bricks of the ball's colour. */
export default function BrickBlaster({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  if (gameRef.current === null) gameRef.current = newGame(0);
  const startLevel = useRef(0);
  const keys = useRef({ left: false, right: false });
  const dragging = useRef(false);
  const [hud, setHud] = useState<Hud>(() => hudOf(newGame(0)));

  const begin = () => {
    const game = gameRef.current;
    if (game && game.phase === "ready") game.phase = "playing";
  };

  const startAt = (level: number, play: boolean) => {
    keyboard.current?.release?.();
    startLevel.current = level;
    const game = newGame(level);
    if (play) game.phase = "playing";
    gameRef.current = game;
    setScore(0);
  };

  const hold = (side: "left" | "right", down: boolean) => {
    if (gameRef.current?.phase === "over") return;
    keys.current[side] = down;
    if (down) begin();
  };

  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    const game = gameRef.current;
    if (!game || game.phase === "over") return;
    const box = event.currentTarget.getBoundingClientRect();
    game.world.paddleX = clampPaddle(((event.clientX - box.left) / box.width) * W);
  };

  const keyboard = useRef<Controls | null>(null);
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
      const { world } = game;

      const move = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (game.phase !== "over" && move !== 0)
        world.paddleX = clampPaddle(world.paddleX + move * KEY_SPEED * dt);

      if (game.phase === "playing") {
        if (world.stuck) {
          game.serve -= dt;
          if (game.serve <= 0) launch(world);
        } else {
          game.timeLeft = Math.max(0, game.timeLeft - dt);
        }
        const result = step(world, dt);
        if (result.destroyed > 0) {
          game.score += result.destroyed * POINTS_PER_BRICK;
          setScore(game.score);
        }
        if (result.lost) {
          game.lives -= 1;
          game.serve = SERVE_DELAY + 0.4;
          if (game.lives <= 0) game.phase = "over";
        } else if (world.remaining === 0) {
          game.score += bonusOf(game);
          setScore(game.score);
          game.phase = "clear";
          game.wait = 1.6;
        }
      } else if (game.phase === "clear") {
        game.wait -= dt;
        if (game.wait <= 0) {
          const paddleX = world.paddleX;
          game.level += 1;
          game.world = worldFor(game.level);
          game.world.paddleX = paddleX;
          game.timeLeft = LEVEL_SECONDS;
          game.serve = SERVE_DELAY;
          game.phase = "playing";
        }
      } else if (game.phase === "ready") {
        step(world, 0);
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
      const down = event.type === "keydown";
      const key = event.key.toLowerCase();
      if (key === "arrowleft" || key === "a") keys.current.left = down;
      else if (key === "arrowright" || key === "d") keys.current.right = down;
      else return;
      event.preventDefault();
      if (down) {
        const game = gameRef.current;
        if (game && game.phase === "ready") game.phase = "playing";
      }
    };
    const release = () => {
      dragging.current = false;
      keys.current = { left: false, right: false };
    };
    keyboard.current = { down: onKey, up: onKey, release: release };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Bounce the ball off your paddle. It only breaks bricks of its own colour; hit a dark paint
          brick to change colour. Catch the ball near the paddle's edge to send it off at an angle.
          Use − and + to jump to any level.
        </p>
      }
      controls={keyboard}
      bindings="Move ← → · Level −/+"
      phase={hud.phase === "clear" ? "playing" : hud.phase}
      enter={() => startAt(startLevel.current, true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          level={hud.level}
          max={LEVELS.length}
          onPick={(level) => startAt(level - 1, false)}
          testId="blaster-level"
        />
        <span
          className="text-neon-red"
          aria-label={`${hud.lives} lives`}
          data-testid="blaster-lives"
        >
          {"♥".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
        <span className="text-neon-yellow">BONUS {hud.bonus}</span>
      </div>

      <div className="game-stage">
        <div className="relative" style={{ width: `min(100%, calc(100cqh * ${W} / ${H}))` }}>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label={`Brick Blaster playfield. Your ball is ${COLOR_NAME[hud.color]}.`}
            className="block h-auto w-full touch-none border-[3px] border-border select-none"
            style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
            onPointerDown={(event) => {
              if (gameRef.current?.phase === "over") return;
              capturePointer(event);
              dragging.current = true;
              drag(event);
              begin();
            }}
            onPointerMove={(event) => {
              if (dragging.current) drag(event);
            }}
            onPointerUp={() => {
              dragging.current = false;
            }}
            onPointerCancel={() => {
              dragging.current = false;
            }}
          />
          {hud.phase !== "playing" && (
            <div
              role="status"
              className={`absolute inset-x-0 top-[55%] flex flex-col items-center gap-3 px-2 text-center ${
                hud.phase === "over" ? "" : "pointer-events-none"
              }`}
            >
              {hud.phase === "ready" && (
                <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                  Level {hud.level}: slide your finger to start
                </p>
              )}
              {hud.phase === "clear" && (
                <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
                  LEVEL CLEAR!
                </p>
              )}
              {hud.phase === "over" && (
                <>
                  <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
                    GAME OVER
                  </p>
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

      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={side === "left" ? "Move left" : "Move right"}
            className="pixel-btn h-14 touch-none text-xl select-none"
            style={{ ["--btn" as string]: "var(--neon-cyan)" }}
            onPointerDown={(event) => {
              capturePointer(event);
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
    </GamePanel>
  );
}
