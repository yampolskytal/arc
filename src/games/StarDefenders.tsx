import { useEffect, useRef, useState, type PointerEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  COLS,
  H,
  PITCH_X,
  PITCH_Y,
  PLAYER_W,
  PLAYER_Y,
  SHIELD_CELL,
  SHIELD_COLS,
  SHIELD_Y,
  UFO_Y,
  W,
  createState,
  step,
  type State,
} from "./starDefenders/engine";

type Phase = "ready" | "playing" | "over";

/** Highest wave the player can jump straight to. */
const MAX_START_WAVE = 10;

const SQUID = [
  ["...xx...", "..xxxx..", ".xxxxxx.", "xx.xx.xx", "xxxxxxxx", "..x..x..", ".x.xx.x.", "x.x..x.x"],
  ["...xx...", "..xxxx..", ".xxxxxx.", "xx.xx.xx", "xxxxxxxx", ".x.xx.x.", "x......x", ".x....x."],
] as const;
const CRAB = [
  [
    "..x.....x..",
    "...x...x...",
    "..xxxxxxx..",
    ".xx.xxx.xx.",
    "xxxxxxxxxxx",
    "x.xxxxxxx.x",
    "x.x.....x.x",
    "...xx.xx...",
  ],
  [
    "..x.....x..",
    "x..x...x..x",
    "x.xxxxxxx.x",
    "xxx.xxx.xxx",
    "xxxxxxxxxxx",
    ".xxxxxxxxx.",
    "..x.....x..",
    ".x.......x.",
  ],
] as const;
const OCTO = [
  [
    "....xxxx....",
    ".xxxxxxxxxx.",
    "xxxxxxxxxxxx",
    "xxx..xx..xxx",
    "xxxxxxxxxxxx",
    "...xx..xx...",
    "..xx.xx.xx..",
    "xx........xx",
  ],
  [
    "....xxxx....",
    ".xxxxxxxxxx.",
    "xxxxxxxxxxxx",
    "xxx..xx..xxx",
    "xxxxxxxxxxxx",
    "..xxx..xxx..",
    ".xx..xx..xx.",
    "..xx....xx..",
  ],
] as const;
const SHIP = [
  "......x......",
  ".....xxx.....",
  ".....xxx.....",
  ".xxxxxxxxxxx.",
  "xxxxxxxxxxxxx",
  "xxxxxxxxxxxxx",
  "xxxxxxxxxxxxx",
  "xxxxxxxxxxxxx",
] as const;
const UFO = [
  ".....xxxxxx.....",
  "...xxxxxxxxxx...",
  "..xxxxxxxxxxxx..",
  ".xx.xx.xx.xx.xx.",
  "xxxxxxxxxxxxxxxx",
  "..xxx..xx..xxx..",
  "...x........x...",
] as const;
const BLAST = [
  "x...x..x...x",
  ".x...xx...x.",
  "...x....x...",
  "xx........xx",
  "...x....x...",
  ".x...xx...x.",
  "x...x..x...x",
] as const;

interface Palette {
  ink: string;
  white: string;
  gray: string;
  top: string;
  mid: string;
  low: string;
  ship: string;
  shield: string;
  ufo: string;
  bomb: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: token("--ink"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    top: token("--neon-pink"),
    mid: token("--neon-violet"),
    low: token("--neon-green"),
    ship: token("--neon-cyan"),
    shield: token("--neon-yellow"),
    ufo: token("--neon-red"),
    bomb: token("--neon-orange"),
  };
}

function sprite(
  ctx: CanvasRenderingContext2D,
  art: readonly string[],
  x: number,
  y: number,
  color: string,
) {
  ctx.fillStyle = color;
  const left = Math.round(x);
  const top = Math.round(y);
  art.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      if (row.charAt(rx) === "x") ctx.fillRect(left + rx, top + ry, 1, 1);
    }
  });
}

function draw(ctx: CanvasRenderingContext2D, state: State, p: Palette, now: number) {
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, W, H);

  // Starfield
  ctx.fillStyle = p.gray;
  for (let i = 0; i < 36; i += 1) {
    if ((i + Math.floor(now / 600)) % 9 === 0) continue;
    ctx.fillRect((i * 73 + 11) % W, (i * 151 + 7) % (H - 30), 1, 1);
  }

  state.alive.forEach((alive, i) => {
    if (!alive) return;
    const row = Math.floor(i / COLS);
    const x = state.fx + (i % COLS) * PITCH_X;
    const y = state.fy + row * PITCH_Y;
    if (row === 0) sprite(ctx, SQUID[state.frame], x + 2, y, p.top);
    else if (row <= 2) sprite(ctx, CRAB[state.frame], x, y, p.mid);
    else sprite(ctx, OCTO[state.frame], x, y, p.low);
  });

  if (state.ufo) sprite(ctx, UFO, state.ufo.x, UFO_Y, p.ufo);

  ctx.fillStyle = p.shield;
  for (const shield of state.shields) {
    shield.cells.forEach((on, i) => {
      if (!on) return;
      ctx.fillRect(
        shield.x + (i % SHIELD_COLS) * SHIELD_CELL,
        SHIELD_Y + Math.floor(i / SHIELD_COLS) * SHIELD_CELL,
        SHIELD_CELL,
        SHIELD_CELL,
      );
    });
  }

  const blink = state.player.invuln > 0 && Math.floor(now / 90) % 2 === 0;
  if (state.phase !== "over" && !blink) sprite(ctx, SHIP, state.player.x, PLAYER_Y, p.ship);

  ctx.fillStyle = p.white;
  for (const shot of state.bullets) ctx.fillRect(Math.round(shot.x), Math.round(shot.y), 1, 4);
  ctx.fillStyle = p.bomb;
  for (const bomb of state.bombs) {
    const x = Math.round(bomb.x);
    const y = Math.round(bomb.y);
    const wiggle = Math.floor(bomb.y / 3) % 2;
    ctx.fillRect(x - wiggle, y, 1, 2);
    ctx.fillRect(x - 1 + wiggle, y + 2, 1, 2);
  }

  for (const blast of state.blasts) sprite(ctx, BLAST, blast.x, blast.y, p.white);

  // Ground line
  ctx.fillStyle = p.low;
  ctx.fillRect(0, H - 3, W, 1);
}

interface Hud {
  wave: number;
  lives: number;
  phase: Phase;
}

/** Star Defenders: shoot down the marching invaders before they land. */
export default function StarDefenders({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const startWave = useRef(1);
  const dragging = useRef(false);
  const keys = useRef({ left: false, right: false });
  const [hud, setHud] = useState<Hud>({ wave: 1, lives: 3, phase: "ready" });

  const hold = (key: "left" | "right", down: boolean) => {
    keys.current[key] = down;
    if (down) started.current = true;
  };

  const startAt = (wave: number, play: boolean) => {
    startWave.current = wave;
    stateRef.current = createState(wave);
    started.current = play;
    setScore(0);
  };

  /** The ship follows a finger dragged across the playfield. */
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    const state = stateRef.current;
    if (!state) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W - PLAYER_W / 2;
    state.player.x = Math.max(2, Math.min(W - PLAYER_W - 2, x));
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
    let sentScore = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const state = stateRef.current;
      if (!state) return;

      if (started.current && state.phase === "playing") {
        const k = keys.current;
        // The ship never stops firing.
        step(state, dt, { move: (k.right ? 1 : 0) - (k.left ? 1 : 0), fire: true }, Math.random);
      }
      if (state.score !== sentScore) {
        sentScore = state.score;
        setScore(state.score);
      }

      draw(ctx, state, palette, now);
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.wave}|${state.lives}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ wave: state.wave, lives: state.lives, phase });
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const down = event.type === "keydown";
      const key = event.key.toLowerCase();
      if (key === "arrowleft" || key === "a") {
        keys.current.left = down;
      } else if (key === "arrowright" || key === "d") {
        keys.current.right = down;
      } else {
        return;
      }
      event.preventDefault();
      if (down) started.current = true;
    };
    const release = () => {
      keys.current = { left: false, right: false };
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

  const pad = (key: "left" | "right", label: string, text: string) => (
    <button
      type="button"
      aria-label={label}
      className="pixel-btn h-14 touch-none select-none"
      style={{ ["--btn" as string]: "var(--neon-cyan)" }}
      onPointerDown={(event) => {
        capturePointer(event);
        hold(key, true);
      }}
      onPointerUp={() => hold(key, false)}
      onPointerCancel={() => hold(key, false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="font-sans text-xl font-bold">{text}</span>
    </button>
  );

  return (
    <div
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          label="WAVE"
          level={hud.wave}
          max={MAX_START_WAVE}
          onPick={(wave) => startAt(wave, false)}
          testId="defenders-wave"
        />
        <span className="text-neon-red" aria-label={`${hud.lives} lives`} data-testid="defenders-lives">
          {"♥".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
      </div>

      <div className="relative" style={{ width: `min(100%, calc(48dvh * ${W} / ${H}))` }}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          aria-label="Star Defenders playfield"
          className="block h-auto w-full touch-none border-[3px] border-border select-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
          onPointerDown={(event) => {
            capturePointer(event);
            dragging.current = true;
            started.current = true;
            drag(event);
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
            className={`absolute inset-x-0 flex flex-col items-center gap-3 px-2 text-center ${
              hud.phase === "ready" ? "pointer-events-none top-[42%]" : "top-[16%]"
            }`}
          >
            {hud.phase === "ready" ? (
              <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                Slide your finger to start
              </p>
            ) : (
              <>
                <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
                  GAME OVER
                </p>
                <button
                  type="button"
                  onClick={() => startAt(startWave.current, true)}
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

      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {pad("left", "Move left", "◀")}
        {pad("right", "Move right", "▶")}
      </div>

      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Your ship fires by itself: slide a finger on the playfield, or use ◀ ▶ or the arrow keys,
        to aim. Top rows score more and the red saucer is worth 100. Use − and + to jump to a
        harder wave.
      </p>
    </div>
  );
}
