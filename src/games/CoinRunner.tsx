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
  "...wwww...", "..wwwwww..", "..wccccw..", "..wckkcw..", "..wwwwww..",
  ".nnwwww...", ".nnwwrww..", ".nnwwwwww.", "...wwww...", "...wnnw...",
  "..ww..ww..", "..ww...ww.", ".nn.....nn", ".ww.....ww",
];
const RUN_B = [...RUN_A.slice(0, 10), "...wwww...", "...wwww...", "..nn.ww...", "..ww.nn..."];
const JUMP = [...RUN_A.slice(0, 6), "nnwwwwwww.", "..wwwwww..", "...wwww...", "..wwwwww..", ".ww....ww.", ".nn....nn.", ".ww....ww.", ".........."]; 
const EARTH = [
  ".....bbbbbb.....", "...bbccccbbbb...", "..bbccggccbbbb..", ".bbccggggcccbbb.",
  ".bccgggggccccbb.", "bbcccgggccccccbb", "bccccggcccccccbb", "bcccccccccggccbb",
  "bbccccccggggccbb", "bbccccccggggcbbb", ".bbccccccgggcbb.", ".bbbcccccccccbb.",
  "..bbbbcccccbbb..", "...bbbbbbbbbb...", ".....bbbbbb.....",
];
const SATELLITE = [
  "........n.........", ".......nn.........", "...bbbbn...bbbb...", "..bccbbn..bbccb...",
  "..bbbbbnnnbbbbb...", "..bccbnwwnbccb....", "..bbbnwwwwnbbb....", ".....nwwrwn.......",
  "......nwwn........", ".....n.n.n........", "....n.....n.......", "...n.......n......",
  "..n.........n.....", ".n...........n....",
];
const PICKUPS = {
  star: ["....y....", "....y....", "..yyyyy..", "yyyyyyyyy", ".yyyyyyy.", "..yyyyy..", "..yy.yy..", ".yy...yy.", ".y.....y."],
  oxygen: ["...nnn...", "..wwwww..", "..wcccw..", "..wcccw..", "..wckcw..", "..wcccw..", "..wcccw..", "..wwwww..", "...nnn..."],
  flag: ["..wyyyyy.", "..wyyyyy.", "..wyyyyy.", "..w......", "..w......", "..w......", "..w......", ".www.....", "nnnnn...."],
} as const;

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
  n: string;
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
    n: token("--px-gray"),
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

  ctx.globalAlpha = 1;
  sprite(ctx, EARTH, 174, 14, p);

  // Grey regolith with slow-moving distant craters and a sharp foreground.
  ctx.fillStyle = p.gray;
  ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = p.w;
  ctx.fillRect(0, GROUND, W, 1);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i += 1) {
    const x = Math.floor((((i * 23 - state.distance) % (W + 23)) + W + 23) % (W + 23) - 10);
    const y = GROUND + 4 + ((i * 5) % 12);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = p.k;
    ctx.fillRect(x, y, 6 + i % 4, 2);
    ctx.fillRect(x + 2, y + 2, 3 + i % 3, 1);
    ctx.fillStyle = p.w;
    ctx.fillRect(x, y - 1, 5, 1);
  }
  ctx.globalAlpha = 1;

  for (const o of state.obstacles) {
    const x = Math.round(o.x);
    if (o.kind === "crater") {
      ctx.fillStyle = p.k;
      ctx.fillRect(x, GROUND - 2, o.w, 5);
      ctx.fillRect(x + 3, GROUND + 3, o.w - 6, 3);
      ctx.fillStyle = p.w;
      ctx.fillRect(x - 1, GROUND - 2, 2, 2);
      ctx.fillRect(x + o.w - 1, GROUND - 2, 2, 2);
    } else if (o.kind === "satellite") {
      sprite(ctx, SATELLITE, x, o.y, p);
    } else {
      ctx.fillStyle = p.gray;
      ctx.fillRect(x + 2, o.y + 3, o.w - 4, o.h - 3);
      ctx.fillRect(x, o.y + 7, o.w, o.h - 7);
      ctx.fillRect(x + Math.floor(o.w / 3), o.y, Math.ceil(o.w / 2), 3);
      ctx.fillStyle = p.w;
      ctx.fillRect(x + 2, o.y + 3, Math.max(2, o.w - 5), 1);
      ctx.fillStyle = p.k;
      ctx.fillRect(x + Math.floor(o.w / 2), o.y + 6, 2, Math.max(2, o.h - 8));
    }
  }

  for (const pickup of state.pickups) {
    const x = Math.round(pickup.x) - 4;
    const y = Math.round(pickup.y) - 4;
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = pickup.kind === "oxygen" ? p.c : p.y;
    ctx.fillRect(x - 2, y - 2, 13, 13);
    ctx.globalAlpha = 1;
    sprite(ctx, PICKUPS[pickup.kind], x, y, p);
  }

  const { runner } = state;
  const frame = !runner.grounded ? JUMP : Math.floor(state.distance / 9) % 2 === 0 ? RUN_A : RUN_B;
  sprite(ctx, frame, RUNNER_X, Math.round(runner.y) - RUNNER_H, p);
}

interface Hud {
  coins: number;
  speed: number;
  phase: Phase;
}

/** Coin Runner: an astronaut jumping lunar hazards and collecting supplies. */
export default function CoinRunner({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const pressed = useRef(false);
  const held = useRef(false);
  const [hud, setHud] = useState<Hud>({ coins: 0, speed: 95, phase: "ready" });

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
      const key = `${state.coins}|${Math.floor(state.speed)}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ coins: state.coins, speed: state.speed, phase });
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
          LOOT {hud.coins}
        </span>
        <span className="text-neon-cyan" data-testid="runner-speed">SPEED {(hud.speed / 95).toFixed(1)}×</span>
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
                Tap to start your moon run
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
        Tap JUMP or the track; hold for a higher jump. Clear craters, lunar rocks and crashed
        satellites. Stars, oxygen tanks and moon flags score 25 each. Your moon run gets faster
        over time. Keys: space or up arrow.
      </p>
    </div>
  );
}
