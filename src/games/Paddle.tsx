import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  BALL,
  BOTTOM_Y,
  H,
  PADDLE_H,
  PADDLE_W,
  TOP_Y,
  W,
  WIN_POINTS,
  clampPaddle,
  createState,
  moveCpu,
  step,
  type Player,
  type State,
} from "./paddle/engine";

type Mode = "2p" | "cpu";
type Phase = "ready" | "serve" | "playing" | "over";

const KEY_SPEED = 170;

interface Hud {
  p1: number;
  p2: number;
  rally: number;
  phase: Phase;
  winner: Player | null;
}

interface Palette {
  ink: string;
  white: string;
  gray: string;
  p1: string;
  p2: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: token("--ink"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    p1: token("--neon-cyan"),
    p2: token("--neon-pink"),
  };
}

function draw(ctx: CanvasRenderingContext2D, state: State, p: Palette) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, W, H);

  // Centre line
  ctx.fillStyle = p.gray;
  ctx.globalAlpha = 0.5;
  for (let x = 2; x < W; x += 10) ctx.fillRect(x, H / 2 - 1, 5, 2);
  ctx.globalAlpha = 1;

  ctx.fillStyle = p.p2;
  ctx.fillRect(Math.round(state.p2x - PADDLE_W / 2), TOP_Y, PADDLE_W, PADDLE_H);
  ctx.fillStyle = p.p1;
  ctx.fillRect(Math.round(state.p1x - PADDLE_W / 2), BOTTOM_Y, PADDLE_W, PADDLE_H);

  if (state.phase !== "over") {
    ctx.fillStyle = p.white;
    ctx.fillRect(Math.round(state.ball.x), Math.round(state.ball.y), BALL, BALL);
  }
}

function ScoreStrip({
  name,
  points,
  tone,
  flipped,
}: {
  name: string;
  points: number;
  tone: string;
  flipped?: boolean;
}) {
  return (
    <div
      className={`flex w-full items-center justify-between gap-3 px-1 ${flipped ? "rotate-180" : ""}`}
      style={{ color: tone }}
    >
      <span className="font-pixel text-[9px]">{name}</span>
      <span className="font-term text-4xl leading-none" data-testid={`paddle-points-${name}`}>
        {points}
      </span>
    </div>
  );
}

/** Paddle: two players, one at each end of the phone. First to 7 wins. */
export default function Paddle({ game: meta, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const modeRef = useRef<Mode>("2p");
  const fingers = useRef(new Map<number, Player>());
  const keys = useRef({ p1: 0, p2: 0 });
  const [mode, setMode] = useState<Mode>("2p");
  const [hud, setHud] = useState<Hud>({ p1: 0, p2: 0, rally: 0, phase: "ready", winner: null });

  const newMatch = (start: boolean) => {
    keyboard.current?.release?.();
    stateRef.current = createState();
    started.current = start;
    setScore(0);
  };

  const chooseMode = (next: Mode) => {
    modeRef.current = next;
    setMode(next);
    newMatch(false);
  };

  /** Slides the paddle of whoever owns this finger to where the finger is. */
  const follow = (event: PointerEvent<HTMLCanvasElement>, player: Player) => {
    const state = stateRef.current;
    if (!state || state.phase === "over") return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = clampPaddle(((event.clientX - box.left) / box.width) * W);
    if (player === 1) state.p1x = x;
    else state.p2x = x;
  };

  const onDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (stateRef.current?.phase === "over") return;
    const topHalf = event.clientY < box.top + box.height / 2;
    const player: Player = topHalf && modeRef.current === "2p" ? 2 : 1;
    capturePointer(event);
    fingers.current.set(event.pointerId, player);
    started.current = true;
    follow(event, player);
  };

  const onMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const player = fingers.current.get(event.pointerId);
    if (player) follow(event, player);
  };

  const onUp = (event: PointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(event.pointerId);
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
    let sentScore = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const state = stateRef.current;
      if (!state) return;

      if (started.current && state.phase !== "over") {
        const cpu = modeRef.current === "cpu";
        const k = keys.current;
        state.p1x = clampPaddle(state.p1x + (cpu ? k.p1 || k.p2 : k.p1) * KEY_SPEED * dt);
        if (cpu) moveCpu(state, dt);
        else state.p2x = clampPaddle(state.p2x + k.p2 * KEY_SPEED * dt);
        const { rally, points } = state;
        const total = points[0] + points[1];
        step(state, dt);
        if (state.points[0] + state.points[1] > total) playSound("collect");
        else if (state.rally > rally) playSound("paddle");
      }
      if (state.bestRally !== sentScore) {
        sentScore = state.bestRally;
        setScore(state.bestRally);
      }

      draw(ctx, state, palette);
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.points[0]}|${state.points[1]}|${state.rally}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({
          p1: state.points[0],
          p2: state.points[1],
          rally: state.rally,
          phase,
          winner: state.winner,
        });
      }
    };
    frame = requestAnimationFrame(tick);

    const held = new Set<string>();
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!["arrowleft", "arrowright", "a", "d"].includes(key)) return;
      event.preventDefault();
      if (event.type === "keydown") {
        held.add(key);
        started.current = true;
      } else {
        held.delete(key);
      }
      keys.current = {
        p1: (held.has("arrowright") ? 1 : 0) - (held.has("arrowleft") ? 1 : 0),
        p2: (held.has("d") ? 1 : 0) - (held.has("a") ? 1 : 0),
      };
    };
    const release = () => {
      held.clear();
      fingers.current.clear();
      keys.current = { p1: 0, p2: 0 };
    };
    keyboard.current = { down: onKey, up: onKey, release: release };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  const twoPlayer = mode === "2p";
  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          First to {WIN_POINTS} wins. Slide a finger on your half to move your paddle; hit the ball
          with the paddle's edge for a sharper angle. Your score is the longest rally of the match.
          Keys: arrows for player 1, A/D for player 2.
        </p>
      }
      controls={keyboard}
      bindings={
        mode === "cpu"
          ? "Drag / ← → / A D move · Mode 1/2"
          : "Drag your side · P1 ← → · P2 A D · Mode 1/2"
      }
      phase={hud.phase}
      enter={() => newMatch(true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-2 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Opponent">
          {(
            [
              ["2p", "2 players"],
              ["cpu", "vs computer"],
            ] as const
          ).map(([id, label], index) => (
            <button
              key={id}
              data-key={index + 1}
              type="button"
              className="pixel-btn px-2 py-2 text-[8px]"
              data-active={mode === id}
              aria-pressed={mode === id}
              style={{ ["--btn" as string]: "var(--neon-yellow)" }}
              onClick={() => chooseMode(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span
          className="font-term text-xl leading-none text-neon-yellow"
          data-testid="paddle-rally"
        >
          RALLY {hud.rally}
        </span>
      </div>

      <div className="game-stage">
        <div
          className="flex flex-col gap-1"
          style={{ width: `min(100%, calc((100cqh - 52px) * ${W} / ${H}))` }}
        >
          <ScoreStrip
            name={twoPlayer ? "PLAYER 2" : "COMPUTER"}
            points={hud.p2}
            tone="var(--neon-pink)"
            flipped={twoPlayer}
          />
          <div className="relative">
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              aria-label="Paddle court. Player 2 defends the top, player 1 the bottom."
              className="block h-auto w-full touch-none border-[3px] border-border select-none"
              style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {hud.phase === "ready" && (
              <>
                {twoPlayer && (
                  <p
                    role="status"
                    className="pointer-events-none absolute inset-x-0 top-[20%] rotate-180 text-center font-term text-xl leading-tight text-neon-pink"
                  >
                    Slide your finger here
                  </p>
                )}
                <p
                  role="status"
                  className="pointer-events-none absolute inset-x-0 bottom-[20%] text-center font-term text-xl leading-tight text-neon-cyan"
                >
                  Slide your finger here
                </p>
              </>
            )}
            {hud.phase === "over" && (
              <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2">
                <ResultTitle
                  outcome={twoPlayer || hud.winner === 1 ? "win" : "loss"}
                  detail={`P1 ${hud.p1} · ${twoPlayer ? "P2" : "CPU"} ${hud.p2}`}
                >
                  {hud.winner === 1 ? "P1 WINS!" : twoPlayer ? "P2 WINS!" : "CPU WINS!"}
                </ResultTitle>
                <button
                  type="button"
                  onClick={() => newMatch(true)}
                  className="pixel-btn"
                  style={{ ["--btn" as string]: "var(--neon-green)" }}
                >
                  Rematch
                </button>
              </div>
            )}
          </div>
          <ScoreStrip name="PLAYER 1" points={hud.p1} tone="var(--neon-cyan)" />
        </div>
      </div>
    </GamePanel>
  );
}
