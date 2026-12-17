import { useEffect, useRef, useState } from "react";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  GROUND,
  H,
  RUNNER_H,
  RUNNER_X,
  W,
  createState,
  step,
  type State,
} from "./coinRunner/engine";

type Phase = "ready" | "playing" | "over";

const RUN_A = [
  "...rrrr...",
  "..rrrrrr..",
  "..yykyy...",
  "..yyyyyy..",
  "...yyyy...",
  "..cccccc..",
  ".yccccccy.",
  ".y.cccc.y.",
  "...cccc...",
  "...bbbb...",
  "..bb..bb..",
  ".bb....bb.",
  ".b......b.",
  "ww......ww",
];
const RUN_B = [...RUN_A.slice(0, 10), "...bbbb...", "...b.bb...", "..bb.b....", "..ww.ww..."];
const JUMP = [...RUN_A.slice(0, 6), "yccccccccy", "...cccc...", "...cccc...", "..bbbbbb..", ".bb....bb.", "ww......ww", "..........", ".........."];

const BAT_UP = ["v..........v", "vv...vv...vv", "vvvvvvvvvvvv", ".vvvwvvwvvv.", "...vvvvvv...", "....v..v....", "............", "............"];
const BAT_DOWN = ["............", "............", "....vvvv....", "vvvvwvvwvvvv", "vvvvvvvvvvvv", "vv..vvvv..vv", "v....vv....v", "............"];

interface Palette {
  r: string;
  y: string;
  c: string;
  b: string;
  v: string;
  g: string;
  w: string;
  k: string;
  gray: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    r: token("--neon-red"),
    y: token("--neon-yellow"),
    c: token("--neon-cyan"),
    b: token("--neon-blue"),
    v: token("--neon-violet"),
    g: token("--neon-green"),
    w: token("--px-white"),
    k: token("--ink"),
    gray: token("--px-gray"),
  };
}

function sprite(ctx: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, p: Palette) {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const ch = row[rx];
      if (!ch || ch === ".") continue;
      ctx.fillStyle = p[ch as keyof Palette];
      ctx.fillRect(x + rx, y + ry, 1, 1);
    }
  });
}

/** Fixed star positions, so the sky does not flicker. */
const STARS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 61) % W,
  y: (i * 37) % (GROUND - 30),
  far: i % 3 === 0,
}));

function draw(ctx: CanvasRenderingContext2D, state: State, p: Palette) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.k;
  ctx.fillRect(0, 0, W, H);

  for (const star of STARS) {
    const drift = state.distance * (star.far ? 0.03 : 0.07);
    const x = (((star.x - drift) % W) + W) % W;
    ctx.globalAlpha = star.far ? 0.35 : 0.7;
    ctx.fillStyle = p.w;
    ctx.fillRect(Math.floor(x), star.y, 1, 1);
  }

  // Distant skyline.
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = p.b;
  for (let i = 0; i < 9; i += 1) {
    const x = ((((i * 34 - state.distance * 0.2) % (W + 34)) + W + 34) % (W + 34)) - 34;
    const h = 14 + ((i * 13) % 22);
    ctx.fillRect(Math.floor(x), GROUND - h, 22, h);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = p.c;
  ctx.fillRect(0, GROUND, W, 1);
  ctx.fillStyle = p.gray;
  for (let i = 0; i < 12; i += 1) {
    const x = (((i * 23 - state.distance) % (W + 23)) + W + 23) % (W + 23) - 10;
    ctx.fillRect(Math.floor(x), GROUND + 4 + ((i * 5) % 12), 5 + (i % 3) * 2, 1);
  }

  for (const o of state.obstacles) {
    const x = Math.round(o.x);
    if (o.kind === "bat") {
      sprite(ctx, Math.floor(state.distance / 14) % 2 === 0 ? BAT_UP : BAT_DOWN, x, o.y, p);
    } else {
      // A neon cactus: a trunk with stubby arms.
      ctx.fillStyle = p.g;
      const mid = x + Math.floor(o.w / 2);
      ctx.fillRect(mid - 2, o.y, 4, o.h);
      ctx.fillRect(x, o.y + 4, 2, Math.max(3, o.h - 10));
      ctx.fillRect(x, o.y + o.h - 6, mid - x, 2);
      ctx.fillRect(x + o.w - 2, o.y + 2, 2, Math.max(3, o.h - 9));
      ctx.fillRect(mid, o.y + o.h - 8, x + o.w - mid, 2);
      ctx.fillStyle = p.k;
      ctx.fillRect(mid - 1, o.y + 2, 1, o.h - 3);
    }
  }

  for (const c of state.pickups) {
    // Coins spin: their width changes as they turn.
    const turn = Math.floor((state.distance + c.x * 3) / 18) % 4;
    const w = turn === 0 ? 6 : turn === 2 ? 2 : 4;
    const x = Math.round(c.x - w / 2);
    ctx.fillStyle = p.y;
    ctx.fillRect(x, c.y - 3, w, 6);
    if (w > 2) {
      ctx.fillRect(x + 1, c.y - 4, w - 2, 8);
      ctx.fillStyle = p.k;
      ctx.fillRect(x + w / 2 - 0.5, c.y - 2, 1, 4);
    }
  }

  const { runner } = state;
  const frame = !runner.grounded ? JUMP : Math.floor(state.distance / 9) % 2 === 0 ? RUN_A : RUN_B;
  sprite(ctx, frame, RUNNER_X, Math.round(runner.y) - RUNNER_H, p);
}

interface Hud {
  coins: number;
  phase: Phase;
}

/** Coin Runner: an endless run. Jump the cacti, stay low under bats, grab the coins. */
export default function CoinRunner({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const pressed = useRef(false);
  const held = useRef(false);
  const [hud, setHud] = useState<Hud>({ coins: 0, phase: "ready" });

  const press = () => {
    const state = stateRef.current;
    if (state?.phase === "over") return;
    started.current = true;
    pressed.current = true;
    held.current = true;
  };
  const release = () => {
    held.current = false;
  };

  const playAgain = () => {
    stateRef.current = createState();
    started.current = true;
    setScore(0);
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

      if (started.current) {
        step(state, dt, { jump: pressed.current, held: held.current }, Math.random);
      }
      pressed.current = false;
      if (state.score !== sentScore) {
        sentScore = state.score;
        setScore(state.score);
      }

      draw(ctx, state, palette);
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.coins}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ coins: state.coins, phase });
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const key = event.key.toLowerCase();
      if (key !== " " && key !== "arrowup" && key !== "w") return;
      if (key === " " && target?.tagName === "BUTTON") {
        // Space belongs to the game while playing, not to the last button tapped.
        if (stateRef.current?.phase === "over") return;
        target.blur();
      }
      event.preventDefault();
      if (event.type === "keyup") {
        held.current = false;
      } else if (!event.repeat && stateRef.current?.phase !== "over") {
        started.current = true;
        pressed.current = true;
        held.current = true;
      }
    };
    const onBlur = () => {
      held.current = false;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [setScore]);

  const jumpHandlers = {
    onPointerDown: (event: React.PointerEvent<Element>) => {
      capturePointer(event);
      press();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };

  return (
    <div
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-xl items-center justify-between gap-2 font-term text-xl leading-none">
        <span className="text-neon-yellow" data-testid="runner-coins">
          COINS {hud.coins}
        </span>
        <span className="text-muted-foreground">25 EACH</span>
      </div>

      <div className="relative w-full max-w-xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          aria-label="Coin Runner track. Tap to jump."
          className="block h-auto w-full touch-none border-[3px] border-border select-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
          {...jumpHandlers}
        />
        {hud.phase !== "playing" && (
          <div
            role="status"
            className={`absolute inset-x-0 top-[18%] flex flex-col items-center gap-3 px-2 text-center ${
              hud.phase === "ready" ? "pointer-events-none" : ""
            }`}
          >
            {hud.phase === "ready" ? (
              <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                Tap to start running
              </p>
            ) : (
              <>
                <p className="bg-ink/85 px-3 py-2 font-pixel text-xs leading-relaxed text-neon-yellow sm:text-sm">
                  GAME OVER
                </p>
                <button
                  type="button"
                  onClick={playAgain}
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

      <button
        type="button"
        aria-label="Jump"
        className="pixel-btn h-20 w-full max-w-xl touch-none select-none"
        style={{ ["--btn" as string]: "var(--neon-pink)" }}
        {...jumpHandlers}
      >
        JUMP
      </button>

      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Tap JUMP or the track to jump; hold for a higher jump. Jump the cacti, stay on the ground
        under bats, and grab coins for 25 each. The run gets faster the further you go. Keys: space
        or up arrow.
      </p>
    </div>
  );
}
