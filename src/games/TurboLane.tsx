import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import {
  CAR_H,
  CAR_W,
  CAR_Y,
  H,
  LANES,
  LANE_W,
  MAX_START_SPEED,
  SHOULDER,
  W,
  createRoad,
  laneX,
  metres,
  outcome,
  steer,
  stepRoad,
  type Outcome,
  type Road,
} from "./turboLane/engine";

type Mode = "2p" | "1p";
type Phase = "ready" | "playing" | "over";

interface Race {
  roads: Road[];
  phase: Phase;
  result: Outcome;
}

function newRace(mode: Mode, level: number): Race {
  // Both players get the same traffic, so the race is fair.
  const seed = Math.floor(Math.random() * 1e9);
  const roads =
    mode === "2p" ? [createRoad(seed, level), createRoad(seed, level)] : [createRoad(seed, level)];
  return { roads, phase: "ready", result: null };
}

interface Palette {
  ink: string;
  road: string;
  white: string;
  gray: string;
  red: string;
  players: [string, string];
  traffic: string[];
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: token("--ink"),
    road: token("--px-black"),
    white: token("--px-white"),
    gray: token("--px-gray"),
    red: token("--neon-red"),
    players: [token("--neon-cyan"), token("--neon-pink")],
    traffic: [
      token("--neon-yellow"),
      token("--neon-orange"),
      token("--neon-violet"),
      token("--neon-blue"),
    ],
  };
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  body: string,
  p: Palette,
  facingUp: boolean,
) {
  const x = Math.round(cx - CAR_W / 2);
  const top = Math.round(y);
  ctx.fillStyle = p.ink;
  ctx.fillRect(x - 1, top + 3, CAR_W + 2, 5);
  ctx.fillRect(x - 1, top + CAR_H - 8, CAR_W + 2, 5);
  ctx.fillStyle = body;
  ctx.fillRect(x + 1, top, CAR_W - 2, CAR_H);
  ctx.fillRect(x, top + 2, CAR_W, CAR_H - 4);
  // Windscreen at the front, lights at the back.
  ctx.fillStyle = p.ink;
  ctx.fillRect(x + 2, facingUp ? top + 5 : top + CAR_H - 10, CAR_W - 4, 5);
  ctx.fillStyle = p.white;
  ctx.fillRect(x + 1, facingUp ? top : top + CAR_H - 2, 3, 2);
  ctx.fillRect(x + CAR_W - 4, facingUp ? top : top + CAR_H - 2, 3, 2);
  ctx.fillStyle = p.red;
  ctx.fillRect(x + 1, facingUp ? top + CAR_H - 2 : top, 3, 2);
  ctx.fillRect(x + CAR_W - 4, facingUp ? top + CAR_H - 2 : top, 3, 2);
}

function drawRoad(
  ctx: CanvasRenderingContext2D,
  road: Road,
  player: 0 | 1,
  p: Palette,
  now: number,
) {
  ctx.fillStyle = p.road;
  ctx.fillRect(0, 0, W, H);

  // Striped kerbs and lane dashes scroll with the distance driven.
  const scroll = road.distance % 24;
  for (let y = -24; y < H; y += 12) {
    ctx.fillStyle = Math.floor((y + 24) / 12) % 2 === 0 ? p.red : p.white;
    ctx.fillRect(0, Math.floor(y + scroll), SHOULDER - 2, 12);
    ctx.fillRect(W - SHOULDER + 2, Math.floor(y + scroll), SHOULDER - 2, 12);
  }
  ctx.fillStyle = p.gray;
  for (let lane = 1; lane < LANES; lane += 1) {
    for (let y = -24; y < H; y += 24) {
      ctx.fillRect(SHOULDER + lane * LANE_W - 1, Math.floor(y + scroll), 2, 12);
    }
  }

  for (const car of road.traffic) {
    drawCar(ctx, laneX(car.lane), car.y, p.traffic[car.paint] ?? p.white, p, true);
  }

  const blink = road.crashed && Math.floor(now / 120) % 2 === 0;
  drawCar(ctx, road.carX, CAR_Y, blink ? p.white : p.players[player], p, true);
  if (road.crashed) {
    ctx.fillStyle = p.traffic[1] ?? p.red;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i * Math.PI) / 3 + now / 300;
      ctx.fillRect(
        Math.round(road.carX + Math.cos(angle) * 12) - 1,
        Math.round(CAR_Y + 4 + Math.sin(angle) * 12) - 1,
        3,
        3,
      );
    }
  }
}

interface Hud {
  phase: Phase;
  result: Outcome;
  metres: number[];
  crashed: boolean[];
}

const NAMES = ["P1", "P2"] as const;

function note(hud: Hud, player: 0 | 1, mode: Mode): string {
  if (hud.phase === "ready") return "Tap a side";
  if (mode === "1p") return hud.phase === "over" ? "CRASH!" : "";
  if (hud.phase === "over") {
    if (hud.result === "draw") return "DRAW!";
    return hud.result === player ? "YOU WIN!" : "YOU LOSE";
  }
  return hud.crashed[player] ? "CRASH! Waiting..." : "";
}

/** Turbo Lane: dodge traffic across three lanes. Two players race on the same traffic. */
export default function TurboLane({ game: meta, setScore }: GameProps) {
  const [mode, setMode] = useState<Mode>("2p");
  const [level, setLevel] = useState(1);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([null, null]);
  const raceRef = useRef<Race | null>(null);
  if (raceRef.current === null) raceRef.current = newRace("2p", 1);
  const levelRef = useRef(1);
  const [hud, setHud] = useState<Hud>({
    phase: "ready",
    result: null,
    metres: [0, 0],
    crashed: [false, false],
  });

  const restart = (nextMode: Mode, nextLevel: number, play: boolean) => {
    const race = newRace(nextMode, nextLevel);
    if (play) race.phase = "playing";
    raceRef.current = race;
    levelRef.current = nextLevel;
    setMode(nextMode);
    setLevel(nextLevel);
    setScore(0);
  };

  const turn = (player: number, dir: number) => {
    const race = raceRef.current;
    const road = race?.roads[player];
    if (!race || !road || race.phase === "over") return;
    race.phase = "playing";
    steer(road, dir);
  };

  const tap = (player: number, flipped: boolean) => (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const right = event.clientX > box.left + box.width / 2;
    // The far player's road is turned around, so their left is the screen's right.
    turn(player, (right ? 1 : -1) * (flipped ? -1 : 1));
  };

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const palette = readPalette();
    let last = performance.now();
    let frame = 0;
    let shown = "";
    let sent = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const race = raceRef.current;
      if (!race) return;
      const [a, b] = race.roads;
      if (!a) return;

      if (race.phase === "playing") {
        for (const road of race.roads) stepRoad(road, dt, levelRef.current);
        if (b) {
          race.result = outcome(a, b);
          if (race.result !== null) race.phase = "over";
        } else if (a.crashed) {
          race.phase = "over";
        }
      }

      race.roads.forEach((road, i) => {
        const ctx = canvases.current[i]?.getContext("2d");
        if (ctx) drawRoad(ctx, road, i === 1 ? 1 : 0, palette, now);
      });

      const best = Math.max(...race.roads.map(metres));
      if (best !== sent) {
        sent = best;
        setScore(best);
      }
      const next: Hud = {
        phase: race.phase,
        result: race.result,
        metres: race.roads.map(metres),
        crashed: race.roads.map((road) => road.crashed),
      };
      const key = JSON.stringify(next);
      if (key !== shown) {
        shown = key;
        setHud(next);
      }
    };
    frame = requestAnimationFrame(tick);

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const race = raceRef.current;
      if (!race || race.phase === "over") return;
      const key = event.key.toLowerCase();
      const solo = race.roads.length === 1;
      let player = 0;
      let dir = 0;
      if (key === "arrowleft") dir = -1;
      else if (key === "arrowright") dir = 1;
      else if (key === "a" || key === "d") {
        dir = key === "a" ? -1 : 1;
        player = solo ? 0 : 1;
      } else return;
      event.preventDefault();
      const road = race.roads[player];
      if (!road) return;
      race.phase = "playing";
      steer(road, dir);
    };
    keyboard.current = { down: onKey };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  const road = (player: 0 | 1, flipped: boolean) => (
    <div className={`flex flex-col gap-1 ${flipped ? "rotate-180" : ""}`}>
      <div className="relative">
        <canvas
          ref={(el) => {
            canvases.current[player] = el;
          }}
          width={W}
          height={H}
          aria-label={`${NAMES[player]} road. Tap the left or right side to change lane.`}
          data-testid={`lane-road-${NAMES[player]}`}
          className="block h-auto w-full touch-none border-[3px] border-border select-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
          onPointerDown={tap(player, flipped)}
        />
        {note(hud, player, mode) && (
          <p
            role="status"
            data-testid={`lane-note-${NAMES[player]}`}
            className={`pointer-events-none absolute inset-x-0 top-[30%] px-1 text-center font-term text-xl leading-tight ${
              player === 0 ? "text-neon-cyan" : "text-neon-pink"
            }`}
          >
            <span className="bg-ink/85 px-1">{note(hud, player, mode)}</span>
          </p>
        )}
      </div>
      <div
        className={`flex items-center justify-between px-1 ${
          player === 0 ? "text-neon-cyan" : "text-neon-pink"
        }`}
      >
        <span className="font-pixel text-[9px]">{mode === "2p" ? NAMES[player] : "YOU"}</span>
        <span
          className="font-term text-2xl leading-none"
          data-testid={`lane-metres-${NAMES[player]}`}
        >
          {hud.metres[player] ?? 0} m
        </span>
      </div>
    </div>
  );

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Tap the left or right side of your road to change lane and dodge the traffic.{" "}
          {mode === "2p"
            ? "Each player holds one end of the phone and gets the same traffic: whoever drives further wins."
            : "Drive as far as you can."}{" "}
          Keys: arrows{mode === "2p" ? " for P1, A/D for P2" : " or A/D"}. Use − and + for a faster
          start.
        </p>
      }
      controls={keyboard}
      bindings="Mode 1/2 · P1 ← → · P2 A D · Speed −/+"
      phase={hud.phase}
      enter={() => restart(mode, level, true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-2 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Players">
          {(
            [
              ["2p", "2 players"],
              ["1p", "1 player"],
            ] as const
          ).map(([id, label], index) => (
            <button
              key={id}
              data-key={index + 1}
              type="button"
              className="pixel-btn px-2 py-2 text-[8px]"
              style={{ ["--btn" as string]: mode === id ? "var(--neon-green)" : "var(--px-gray)" }}
              aria-pressed={mode === id}
              onClick={() => restart(id, level, false)}
            >
              {label}
            </button>
          ))}
        </div>
        <LevelPicker
          label="SPEED"
          level={level}
          max={MAX_START_SPEED}
          onPick={(next) => restart(mode, next, false)}
          testId="lane-speed"
        />
      </div>

      <div className="game-stage">
        <div
          className="race-track relative flex flex-col gap-1"
          style={{
            width: `min(100%, calc(${mode === "2p" ? "(50cqh - 32px)" : "(100cqh - 28px)"} * ${W} / ${H}))`,
          }}
        >
          {mode === "2p" && road(1, true)}
          {road(0, false)}
          {hud.phase === "over" && (
            <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center">
              <button
                type="button"
                onClick={() => restart(mode, level, true)}
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                {mode === "2p" ? "Rematch" : "Play again"}
              </button>
            </div>
          )}
        </div>
      </div>
    </GamePanel>
  );
}
