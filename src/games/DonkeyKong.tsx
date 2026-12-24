import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { family, reunionLift } from "./donkeyKong/family";
import { cameraTop, viewHeight } from "./donkeyKong/camera";
import { MAN, CHAIR, COSTUME } from "./shared/sprites";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  FLOORS,
  GIRDER_H,
  GOAL_FLOOR,
  H,
  KONG_FLOOR,
  LADDERS,
  W,
  createState,
  step,
  surfaceY,
  type Phase as EnginePhase,
  type State,
} from "./donkeyKong/engine";

type Phase = "ready" | EnginePhase;

/** Highest level the player can jump straight to. */
const MAX_START_LEVEL = 8;

const HERO_STEP = [...MAN.slice(0, 11), ".jj...jj..", ".jj....jj.", ".ww....ww."];

const KONG = [
  ".....oooooo.....",
  "....oooooooo....",
  "...ooyyooyyoo...",
  "...oywkyywkyo...",
  "...oyyyyyyyyo...",
  "....oyykkyyo....",
  "..oooyyyyyyooo..",
  ".oooooyyyyooooo.",
  "ooooooyyyyoooooo",
  "ooo.oooyyooo.ooo",
  "ooo.oooooooo.ooo",
  "yyy.oooooooo.yyy",
  "....oooooooo....",
  "....ooo..ooo....",
  "...oooo..oooo...",
  "..yyyyy..yyyyy..",
];

interface Palette {
  a: string;
  j: string;
  s: string;
  h: string;
  t: string;
  r: string;
  b: string;
  y: string;
  o: string;
  p: string;
  c: string;
  w: string;
  k: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ...COSTUME,
    a: "#99552f",
    b: token("--neon-blue"),
    y: token("--neon-yellow"),
    o: token("--neon-orange"),
    p: token("--neon-pink"),
    c: token("--neon-cyan"),
    w: token("--px-white"),
    k: token("--ink"),
  };
}

function sprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  p: Palette,
  flip = false,
) {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const ch = row[flip ? row.length - 1 - rx : rx];
      if (!ch || ch === ".") continue;
      ctx.fillStyle = p[ch as keyof Palette];
      ctx.fillRect(x + rx, y + ry, 1, 1);
    }
  });
}

/** The girders and ladders never change, so they are painted once. */
function paintStage(p: Palette): HTMLCanvasElement {
  const stage = document.createElement("canvas");
  stage.width = W;
  stage.height = H;
  const ctx = stage.getContext("2d");
  if (!ctx) return stage;
  ctx.fillStyle = p.k;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = p.c;
  for (const ladder of LADDERS) {
    const top = surfaceY(ladder.from + 1, ladder.x);
    const bottom = surfaceY(ladder.from, ladder.x);
    ctx.fillRect(ladder.x - 4, top, 1, bottom - top);
    ctx.fillRect(ladder.x + 3, top, 1, bottom - top);
    for (let y = bottom - 3; y > top + GIRDER_H; y -= 4) ctx.fillRect(ladder.x - 4, y, 8, 1);
  }

  FLOORS.forEach((floor, index) => {
    for (let x = floor.xa; x < floor.xb; x += 16) {
      const y = surfaceY(index, x + 8);
      ctx.fillStyle = p.p;
      ctx.fillRect(x, y, 16, GIRDER_H);
      ctx.fillStyle = p.k;
      ctx.fillRect(x + 1, y + 2, 6, 2);
      ctx.fillRect(x + 9, y + 2, 6, 2);
    }
  });
  return stage;
}

function draw(
  ctx: CanvasRenderingContext2D,
  stage: HTMLCanvasElement,
  state: State,
  p: Palette,
  now: number,
) {
  ctx.drawImage(stage, 0, 0);

  const goal = FLOORS[GOAL_FLOOR];
  const hop = state.phase === "clear" ? reunionLift(state.wait) : 0;
  if (goal) {
    for (const { rows, offset } of family) {
      sprite(ctx, rows, goal.xa + offset, goal.ya - rows.length - hop, p);
    }
  }

  // Kong lifts a little just before each throw.
  const lift = state.phase === "playing" && state.spawn < 0.35 ? 1 : 0;
  sprite(ctx, KONG, 6, surfaceY(KONG_FLOOR, 14) - KONG.length - lift, p);

  for (const b of state.barrels) {
    sprite(ctx, CHAIR, Math.round(b.x) - 5, Math.round(b.y) - CHAIR.length, p);
  }

  const hero = state.player;
  const hidden = state.phase === "dying" && Math.floor(now / 110) % 2 === 0;
  if (!hidden && state.phase !== "over") {
    const stepping = hero.mode !== "jump" && Math.floor(hero.walked / 5) % 2 === 1;
    sprite(
      ctx,
      stepping ? HERO_STEP : MAN,
      Math.round(hero.x) - 5,
      Math.round(hero.y) - MAN.length - hop,
      p,
      hero.face < 0,
    );
  }
}

interface Hud {
  level: number;
  lives: number;
  bonus: number;
  phase: Phase;
}

type Hold = "left" | "right" | "up" | "down";

const KEYS: Record<string, Hold> = {
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
};

const PAD: readonly { hold: Hold; label: string; text: string }[] = [
  { hold: "left", label: "Move left", text: "◀" },
  { hold: "right", label: "Move right", text: "▶" },
  { hold: "up", label: "Climb up", text: "▲" },
  { hold: "down", label: "Climb down", text: "▼" },
];

/** Chair Hopper: climb the girders, jump the sliding chairs and reach the top. */
export default function DonkeyKong({ game: meta, score, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const started = useRef(false);
  const startLevel = useRef(1);
  const held = useRef({ left: false, right: false, up: false, down: false });
  const jump = useRef(false);
  const [hud, setHud] = useState<Hud>({ level: 1, lives: 3, bonus: 3000, phase: "ready" });

  const startAt = (level: number, play: boolean) => {
    keyboard.current?.release?.();
    startLevel.current = level;
    stateRef.current = createState(level);
    started.current = play;
    setScore(0);
  };

  const hold = (key: Hold, down: boolean) => {
    if (stateRef.current?.phase === "over") return;
    held.current[key] = down;
    if (down) started.current = true;
  };

  const pressJump = () => {
    if (stateRef.current?.phase === "over") return;
    jump.current = true;
    started.current = true;
  };

  const viewport = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(H);
  useEffect(() => {
    const field = viewport.current;
    if (!field || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setVisible(viewHeight(field.clientWidth, field.clientHeight));
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const palette = readPalette();
    const stage = paintStage(palette);
    let last = performance.now();
    let frame = 0;
    let shown = "";
    let top = 0;
    let previousHeight = 0;
    let sentScore = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const state = stateRef.current;
      if (!state) return;

      if (started.current) {
        const k = held.current;
        const { mode, y } = state.player;
        const lives = state.lives;
        step(
          state,
          dt,
          {
            move: (k.right ? 1 : 0) - (k.left ? 1 : 0),
            climb: (k.up ? 1 : 0) - (k.down ? 1 : 0),
            jump: jump.current,
          },
          Math.random,
        );
        if (state.lives < lives) playSound("hit");
        else if (mode !== "jump" && state.player.mode === "jump") playSound("jump");
        else if (state.player.mode === "climb" && state.player.y !== y) playSound("climb");
      }
      jump.current = false;
      if (state.score !== sentScore) {
        sentScore = state.score;
        setScore(state.score);
      }

      // Follow the climb without bobbing on every jump.
      if (state.player.mode !== "jump" || canvas.height !== previousHeight) {
        top = cameraTop(state.player.y, canvas.height);
        previousHeight = canvas.height;
      }
      ctx.setTransform(1, 0, 0, 1, 0, -top);
      draw(ctx, stage, state, palette, now);
      const phase: Phase = !started.current ? "ready" : state.phase;
      const key = `${state.level}|${state.lives}|${state.bonus}|${phase}`;
      if (key !== shown) {
        shown = key;
        setHud({ level: state.level, lives: state.lives, bonus: state.bonus, phase });
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      const down = event.type === "keydown";
      if (event.key === " ") {
        event.preventDefault();
        if (down && !event.repeat) {
          jump.current = true;
          started.current = true;
        }
        return;
      }
      const key = KEYS[event.key.toLowerCase()];
      if (!key) return;
      event.preventDefault();
      held.current[key] = down;
      if (down) started.current = true;
    };
    const release = () => {
      jump.current = false;
      held.current = { left: false, right: false, up: false, down: false };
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
          Climb the ladders to reach your family before the bonus runs down. Jump a wooden chair for
          100. Hold ▲ next to a ladder to climb; tap JUMP or the playfield to jump. Keys: arrows or
          WASD, space to jump. Use − and + to jump to a harder level.
        </p>
      }
      controls={keyboard}
      bindings="← → move · ↑ ↓ climb · WASD or pad · Tap / SPACE jump · Level −/+"
      phase={hud.phase === "clear" ? "playing" : hud.phase}
      enter={() => startAt(startLevel.current, true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          level={hud.level}
          max={MAX_START_LEVEL}
          onPick={(level) => startAt(level, false)}
          testId="kong-level"
        />
        <span className="text-neon-red" aria-label={`${hud.lives} lives`} data-testid="kong-lives">
          {"♥".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
        <span className="text-neon-yellow" data-testid="kong-bonus">
          BONUS {hud.bonus}
        </span>
      </div>

      <div ref={viewport} className="game-stage">
        <div className="relative" style={{ width: `min(100%, calc(100cqh * ${W} / ${visible}))` }}>
          <canvas
            ref={canvasRef}
            width={W}
            height={visible}
            aria-label="Chair Hopper stage. Help Dad climb to Mom, Daughter, Brother and Younger Sister."
            className="block h-auto w-full touch-none border-[3px] border-border select-none"
            style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${visible}` }}
            onPointerDown={pressJump}
          />
          {hud.phase !== "playing" && hud.phase !== "dying" && (
            <div
              role="status"
              className={`absolute inset-x-0 top-[42%] flex flex-col items-center gap-3 px-2 text-center ${
                hud.phase === "over" ? "" : "pointer-events-none"
              }`}
            >
              {hud.phase === "ready" && (
                <p className="bg-ink/85 px-2 font-term text-lg leading-tight text-neon-yellow sm:text-xl">
                  Climb ↑ · Jump SPACE
                </p>
              )}
              {hud.phase === "clear" && (
                <ResultTitle outcome="clear" detail={`SCORE ${score}`}>
                  FAMILY REUNITED!
                </ResultTitle>
              )}
              {hud.phase === "over" && (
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
        {PAD.map((key) => (
          <button
            key={key.hold}
            type="button"
            aria-label={key.label}
            className="pixel-btn h-14 touch-none px-0 select-none"
            style={{ ["--btn" as string]: "var(--neon-cyan)" }}
            onPointerDown={(event) => {
              capturePointer(event);
              hold(key.hold, true);
            }}
            onPointerUp={() => hold(key.hold, false)}
            onPointerCancel={() => hold(key.hold, false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span className="font-sans text-xl font-bold">{key.text}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label="Jump"
          className="pixel-btn h-14 touch-none px-0 select-none"
          style={{ ["--btn" as string]: "var(--neon-pink)" }}
          onPointerDown={pressJump}
          onContextMenu={(event) => event.preventDefault()}
        >
          JUMP
        </button>
      </div>
    </GamePanel>
  );
}
