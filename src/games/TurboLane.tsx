import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { computerDriver } from "./turboLane/computer";
import { GamePanel, type Controls } from "./shared/GamePanel";
import "./turboLane/spot.css";
import { PixelIcon } from "./shared/PixelIcon";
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
  PIXELS_PER_METRE,
  SHOULDER,
  W,
  createRoad,
  laneX,
  metres,
  outcome,
  steer,
  spotYellow,
  total,
  stepRoad,
  type Outcome,
  type Road,
} from "./turboLane/engine";

type Mode = "2p" | "1p" | "cpu";
type Phase = "ready" | "playing" | "over";

const yellowCar = [".yyyy.", "kyyyyk", ".kkkk.", ".cccc.", ".yyyy.", "kyyyyk", ".yyyy.", ".ryyr."];
const signed = (points: number) => (points > 0 ? `+${points}` : String(points));
const paused = () => document.hidden || !!document.querySelector("dialog[open]");
interface Race {
  cpu: ReturnType<typeof computerDriver> | undefined;
  feedback: { points: number; at: number }[];
  roads: Road[];
  phase: Phase;
  result: Outcome;
}

function newRace(mode: Mode, level: number): Race {
  // Both players get the same traffic, so the race is fair.
  const seed = Math.floor(Math.random() * 1e9);
  const roads =
    mode !== "1p" ? [createRoad(seed, level), createRoad(seed, level)] : [createRoad(seed, level)];
  return {
    cpu: mode === "cpu" ? computerDriver(seed) : undefined,
    roads,
    feedback: [],
    phase: "ready",
    result: null,
  };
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
  bonus: number[];
  totals: number[];
  feedback: { points: number; at: number }[];
  phase: Phase;
  result: Outcome;
  speed: number;
  metres: number[];
  crashed: boolean[];
}

const SPOT_KEYS = ["Enter", "2"] as const;

function note(hud: Hud, player: 0 | 1, mode: Mode): string {
  if (mode === "cpu" && player === 1) return hud.crashed[player] ? "CRASH!" : "";
  if (hud.phase === "ready") return "Tap a side";
  if (mode === "1p") return "";
  if (hud.phase === "over") {
    if (hud.result === "draw") return "DRAW!";
    return hud.result === player ? "YOU WIN!" : "YOU LOSE";
  }
  return hud.crashed[player] ? "CRASH! Waiting..." : "";
}

/** Turbo Lane: dodge traffic across three lanes. Two players race on the same traffic. */
export default function TurboLane({ game: meta, setScore }: GameProps) {
  const [mode, setMode] = useState<Mode>("2p");
  const names = ["P1", mode === "cpu" ? "CPU" : "P2"] as const;
  const [level, setLevel] = useState(1);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([null, null]);
  const raceRef = useRef<Race | null>(null);
  if (raceRef.current === null) raceRef.current = newRace("2p", 1);
  const [hud, setHud] = useState<Hud>({
    phase: "ready",
    result: null,
    speed: 0,
    bonus: [0, 0],
    totals: [0, 0],
    feedback: [],
    metres: [0, 0],
    crashed: [false, false],
  });

  const restart = (nextMode: Mode, nextLevel: number, play: boolean) => {
    const race = newRace(nextMode, nextLevel);
    if (play) race.phase = "playing";
    raceRef.current = race;
    setMode(nextMode);
    setLevel(nextLevel);
    setScore(0);
  };

  const turn = (player: number, dir: number) => {
    const race = raceRef.current;
    const road = race?.roads[player];
    if (!race || !road || race.phase === "over" || (race.cpu && player === 1)) return;
    race.phase = "playing";
    steer(road, dir);
  };

  const tap = (player: number, flipped: boolean) => (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const right = event.clientX > box.left + box.width / 2;
    // The far player's road is turned around, so their left is the screen's right.
    turn(player, (right ? 1 : -1) * (flipped ? -1 : 1));
  };

  const spot = (player: number) => {
    const race = raceRef.current;
    const road = race?.roads[player];
    if (
      !race ||
      race.phase !== "playing" ||
      race.roads.length !== 2 ||
      !road ||
      (race.cpu && player === 1) ||
      road.crashed ||
      paused()
    )
      return;
    const points = spotYellow(road);
    race.feedback[player] = { points, at: performance.now() };
    playSound(points > 0 ? "collect" : "miss");
  };

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const palette = readPalette();
    // Resolve steering, collisions and both finish positions on the same clock.
    const interval = 1 / 120;
    let pending = 0;
    let last = performance.now();
    let running: Race | null = null;
    const resetClock = () => {
      last = performance.now();
      pending = 0;
    };
    document.addEventListener("visibilitychange", resetClock);
    let frame = 0;
    let shown = "";
    let sent = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      const race = raceRef.current;
      if (!race) return;
      const [a, b] = race.roads;
      if (!a) return;

      const active = race.phase === "playing" && !paused();
      pending = active && running === race ? pending + dt : 0;
      running = active ? race : null;
      const speed = Math.floor(a.speed / (5 * PIXELS_PER_METRE)),
        crashA = a.crashed,
        crashB = b?.crashed;
      while (pending >= interval && race.phase === "playing") {
        pending -= interval;
        if (race.cpu && b) {
          const points = race.cpu(b, interval);
          if (points) race.feedback[1] = { points, at: now };
        }
        for (const road of race.roads) stepRoad(road, interval);
        if (b) {
          race.result = outcome(a, b);
          if (race.result !== null) race.phase = "over";
        } else if (a.crashed) {
          race.phase = "over";
        }
      }

      if ((!crashA && a.crashed) || (!crashB && b?.crashed)) playSound("hit");
      else if (Math.floor(a.speed / (5 * PIXELS_PER_METRE)) > speed) playSound("rev");
      race.roads.forEach((road, i) => {
        const ctx = canvases.current[i]?.getContext("2d");
        if (ctx) drawRoad(ctx, road, i === 1 ? 1 : 0, palette, now);
      });

      const best = race.cpu ? metres(a) : Math.max(...race.roads.map(metres));
      if (best !== sent) {
        sent = best;
        setScore(best);
      }
      const next: Hud = {
        phase: race.phase,
        result: race.result,
        speed: Math.floor(Math.max(...race.roads.map((road) => road.speed)) / PIXELS_PER_METRE),
        bonus: race.roads.map((road) => road.bonus),
        totals: race.roads.map(total),
        feedback: race.feedback.slice(),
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
        if (race.cpu) return;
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
      document.removeEventListener("visibilitychange", resetClock);
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);

  const road = (player: 0 | 1, flipped: boolean) => (
    <div className={`relative flex flex-col gap-1 ${flipped ? "rotate-180" : ""}`}>
      {mode !== "1p" && hud.phase !== "over" && (
        <div className="yellow-pad font-term">
          <span className={player === 0 ? "text-neon-cyan" : "text-neon-pink"}>
            {names[player]} {player === 0 ? "← →" : mode === "cpu" ? "" : "A/D"}
            <br />
            YELLOW BONUS
            <br />
            {signed(hud.bonus[player] ?? 0)}
          </span>
          {!(mode === "cpu" && player === 1) && (
            <button
              type="button"
              className="pixel-btn"
              aria-label={`${names[player]} spot yellow — ${SPOT_KEYS[player]}`}
              disabled={hud.phase !== "playing" || hud.crashed[player]}
              onPointerDown={(e) => {
                if (e.button === 0) {
                  e.preventDefault();
                  spot(player);
                }
              }}
              onClick={(e) => {
                if (e.detail === 0) spot(player);
              }}
            >
              <PixelIcon
                key={hud.feedback[player]?.at}
                grid={yellowCar}
                className={hud.feedback[player] ? "size-7 yellow-hit" : "size-7"}
              />
              <strong>{SPOT_KEYS[player].toUpperCase()}</strong>
              <span>SPOT YELLOW</span>
            </button>
          )}
          <div className="yellow-hint">
            {mode === "cpu" && player === 1 ? (
              "Auto driver"
            ) : (
              <>See yellow on your road? Press {SPOT_KEYS[player]}!</>
            )}
            {hud.feedback[player] && (
              <span key={hud.feedback[player].at} role="status" className="yellow-call">
                {hud.feedback[player].points > 0 ? (
                  <span className="arc-streak">+100! YELLOW CAR SPOTTED</span>
                ) : (
                  "-50! NO NEW YELLOW CAR"
                )}
              </span>
            )}
          </div>
        </div>
      )}
      <div className="relative">
        <canvas
          ref={(el) => {
            canvases.current[player] = el;
          }}
          width={W}
          height={H}
          aria-label={
            mode === "cpu" && player === 1
              ? "Computer road"
              : `${names[player]} road. Tap the left or right side to change lane.`
          }
          data-testid={`lane-road-${names[player]}`}
          className="block h-auto w-full touch-none border-[3px] border-border select-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
          onPointerDown={tap(player, flipped)}
        />
        {note(hud, player, mode) && (
          <p
            role="status"
            data-testid={`lane-note-${names[player]}`}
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
        <span className="font-pixel text-[9px]">{mode !== "1p" ? names[player] : "YOU"}</span>
        <span
          className={`font-term text-2xl leading-none ${(hud.metres[player] ?? 0) >= 500 ? "arc-streak" : ""}`}
          key={Math.floor((hud.metres[player] ?? 0) / 500)}
          data-testid={`lane-metres-${names[player]}`}
        >
          {hud.metres[player] ?? 0} m
        </span>
      </div>
    </div>
  );

  return (
    <GamePanel
      startCue="rev"
      // Handle spotting before GamePanel's mode shortcuts and native button activation.
      onKeyDownCapture={(e) => {
        const race = raceRef.current;
        if (
          race?.phase !== "playing" ||
          race.roads.length !== 2 ||
          paused() ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.nativeEvent.isComposing
        )
          return;
        const two = e.code === "Digit2" || (e.key === "2" && !e.code);
        if (!two && e.key !== "Enter" && e.key !== " " && e.key !== "2") return;
        e.preventDefault();
        if (e.repeat) return;
        if (two) spot(1);
        else if (e.key === "Enter") spot(0);
      }}
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          {mode === "1p" ? (
            <>
              Tap the left or right side of your road to change lane and dodge the traffic. Drive as
              far as you can. Speed increases automatically. Steer with ←/→ or A/D. Use −/+ before
              the race to choose a starting speed.
            </>
          ) : (
            <>
              Tap left or right to steer, or use{" "}
              {mode === "cpu" ? "←/→ against the computer" : "P1 ←/→ and P2 A/D"}. Choose a starting
              speed with −/+. Both roads speed up automatically.
              <span className="yellow-guide">
                <strong>YELLOW CAR CHALLENGE</strong>
                Watch the traffic on YOUR side of the road! About 1 in 10 cars is YELLOW. Tap your
                yellow car button while the car is visible on YOUR road.
                <b>
                  {mode === "cpu"
                    ? "Press ENTER to spot. The CPU drives and spots independently."
                    : "P1 arrows · ENTER / P2 WASD · 2 (number row)"}
                </b>
                Correct spot = +100 bonus points.
                <br />
                Wrong press = -50 bonus points.
                <br />
                Each yellow car counts ONCE per player. Don’t spam the button!
                <b>Metres + bonus = final score. Highest total wins!</b>
              </span>
            </>
          )}
        </p>
      }
      controls={keyboard}
      bindings={
        mode === "cpu"
          ? "Tap / ← → steer · ENTER spot · CPU drives P2"
          : mode !== "1p"
            ? "Tap to steer · P1 ← → spot ENTER · P2 A/D spot 2"
            : "Mode 1/2/3 · Tap / ← → / A D steer · Auto speed"
      }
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
              ["cpu", "vs CPU"],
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
        {hud.phase === "playing" ? (
          <span
            data-testid="lane-speed"
            className="flex h-8 items-center justify-center font-term text-xl leading-none"
          >
            SPEED {hud.speed} m/s
          </span>
        ) : (
          <LevelPicker
            label="SPEED"
            level={level}
            max={MAX_START_SPEED}
            onPick={(next) => restart(mode, next, false)}
            testId="lane-speed"
          />
        )}
      </div>

      <div className="game-stage">
        <div
          className={`race-track relative flex flex-col gap-1 ${mode !== "1p" ? "yellow-race" : ""}`}
          style={{
            width: `min(100%, calc(${mode !== "1p" ? "(50cqh - 32px)" : "(100cqh - 28px)"} * ${W} / ${H}))`,
          }}
        >
          {mode !== "1p" && road(1, true)}
          {road(0, false)}
          {hud.phase === "over" && mode === "1p" && (
            <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2">
              <ResultTitle outcome="loss" detail={`${hud.metres[0]} m`}>
                GAME OVER
              </ResultTitle>
              <button
                type="button"
                onClick={() => restart(mode, level, true)}
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                Play again
              </button>
            </div>
          )}
        </div>
        {mode !== "1p" && hud.phase === "over" && (
          <div className="absolute flex flex-col items-center gap-2 border-2 border-neon-yellow bg-ink p-2 font-term text-lg leading-none">
            <ResultTitle
              outcome={
                hud.result === "draw" ? "draw" : mode === "cpu" && hud.result === 1 ? "loss" : "win"
              }
            >
              {hud.result === "draw"
                ? "DRAW!"
                : hud.result === 0
                  ? "P1 WINS!"
                  : `${names[1]} WINS!`}
            </ResultTitle>
            <table className="text-center">
              <thead>
                <tr>
                  <th />
                  <th>Race</th>
                  <th className="px-3">Yellow bonus</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {names.map((name, i) => (
                  <tr key={name}>
                    <th className="pr-2">{name}</th>
                    <td>{hud.metres[i]}</td>
                    <td>{signed(hud.bonus[i] ?? 0)}</td>
                    <td>{hud.totals[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              type="button"
              className="pixel-btn"
              onClick={() => restart(mode, level, true)}
              style={{ ["--btn" as string]: "var(--neon-green)" }}
            >
              Rematch
            </button>
          </div>
        )}
      </div>
      {mode !== "1p" && hud.phase !== "over" && (
        <div className="yellow-rules font-term">
          <strong>YELLOW CAR CHALLENGE</strong>
          <span>Spot yellow on YOUR road while visible · 1 in 10</span>
          <span>Once per car · +100 right / −50 wrong · Adds to score</span>
        </div>
      )}
    </GamePanel>
  );
}
