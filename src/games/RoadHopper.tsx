import { ResultTitle, Milestone } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./types";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import {
  createState,
  hop,
  step,
  nextLevel,
  MAX_LEVEL,
  W,
  H,
  ROWS,
  CELL,
  cameraTop,
  type Direction,
  type State,
} from "./roadHopper/engine";
import { draw } from "./roadHopper/art";

type Hud = Pick<State, "phase" | "level" | "lives" | "quip"> & {
  time: number;
  couches: number;
  position: string;
  view: string;
};
function readHud(s: State): Hud {
  return {
    phase: s.phase,
    level: s.level,
    lives: s.lives,
    quip: s.quip,
    time: Math.ceil(s.time),
    couches: s.filled.length,
    position: `Row ${ROWS - s.row}, column ${Math.floor(s.x) + 1}`,
    view: `Camera row ${Math.floor(cameraTop(s.row) / CELL)}`,
  };
}

/** One-player lane crossing, from city chaos to the comfort of a couch. */
export default function RoadHopper({ game, score, setScore }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<State>(createState());
  const [hud, setHud] = useState<Hud>(() => readHud(state.current));
  const [sound, setSound] = useState(false);
  const soundOn = useRef(false);
  const audio = useRef<AudioContext | null>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const move = (dir: Direction) => {
    hop(state.current, dir);
  };
  const fresh = (level: number) => {
    swipe.current = null;
    state.current = createState(level);
    setScore(0);
    setHud(readHud(state.current));
  };
  const play = () => {
    swipe.current = null;
    if (state.current.phase === "clear") state.current = nextLevel(state.current);
    else if (state.current.phase === "over") fresh(hud.level);
    state.current.phase = "playing";
    setHud(readHud(state.current));
  };
  const toggleSound = () => {
    soundOn.current = !soundOn.current;
    setSound(soundOn.current);
    if (soundOn.current) {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch {
        soundOn.current = false;
        setSound(false);
      }
    }
  };
  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now(),
      frame = 0,
      shown = "",
      sent = -1;
    const bleep = (kind: NonNullable<State["sound"]>) => {
      const a = audio.current;
      if (!soundOn.current || !a || a.state !== "running") return;
      const notes =
        kind === "hop"
          ? [440]
          : kind === "bonus"
            ? [660, 880]
            : kind === "couch"
              ? [523, 659, 784, 1046]
              : [130, 90];
      notes.forEach((freq, i) => {
        const o = a.createOscillator(),
          g = a.createGain(),
          t = a.currentTime + i * 0.07;
        o.type = "square";
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.035, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        o.connect(g);
        g.connect(a.destination);
        o.start(t);
        o.stop(t + 0.1);
      });
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.035);
      last = now;
      const s = state.current;
      if (!document.hidden) step(s, dt);
      if (s.sound) {
        bleep(s.sound);
        s.sound = null;
      }
      draw(ctx, s, now / 1000, reduced);
      if (s.score !== sent) {
        sent = s.score;
        setScore(s.score);
      }
      const next = readHud(s),
        key = JSON.stringify(next);
      if (key !== shown) {
        shown = key;
        setHud(next);
      }
    };
    frame = requestAnimationFrame(tick);
    const keys: Record<string, Direction> = {
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
    };
    const keydown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      const dir = keys[e.key.toLowerCase()];
      if (dir) {
        e.preventDefault();
        if (!e.repeat) hop(state.current, dir);
      }
    };
    keyboard.current = { down: keydown };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [setScore]);
  useEffect(
    () => () => {
      void audio.current?.close().catch(() => {});
    },
    [],
  );
  const controls: { dir: Direction; glyph: string }[] = [
    { dir: "up", glyph: "▲" },
    { dir: "left", glyph: "◀" },
    { dir: "down", glyph: "▼" },
    { dir: "right", glyph: "▶" },
  ];
  return (
    <GamePanel
      instructions={
        <p className="max-w-xl text-center text-xs text-muted-foreground">
          Dodge traffic, chairs and zombies. Ride moon rocks, satellites and capsules across the
          void. Fill four empty couches! Diner snacks give 100 points. Arrows / WASD, D-pad or
          swipe.
        </p>
      }
      controls={keyboard}
      bindings="Swipe / pad / arrows / WASD hop · M sound · Level −/+"
      enterAction={hud.phase === "clear" ? "advance" : undefined}
      phase={hud.phase}
      enter={play}
      className="road-game pixel-panel flex flex-1 w-full flex-col items-center gap-2 p-2 sm:p-3"
      style={{ borderColor: `var(--neon-${game.color})` }}
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <LevelPicker level={hud.level} max={MAX_LEVEL} onPick={fresh} testId="hopper-level" />
        <button
          type="button"
          className="pixel-btn px-2 py-2 text-[9px]"
          data-key="m"
          aria-label="8-bit sound"
          aria-pressed={sound}
          onClick={toggleSound}
        >
          SOUND {sound ? "ON" : "OFF"}
        </button>
      </div>
      <div className="flex w-full justify-between gap-2 font-term text-xl">
        <span className="text-neon-red" data-testid="hopper-lives">
          ♥ {hud.lives}
        </span>
        <span className="text-neon-yellow" data-testid="hopper-timer">
          TIME {hud.time}
        </span>
        <span className="text-neon-cyan" data-testid="hopper-couches">
          COUCHES {hud.couches}/4
        </span>
      </div>

      <div className="game-stage">
        <div className="road-field relative">
          <canvas
            ref={canvas}
            width={W}
            height={H}
            aria-label="Road Hopper crossing. Swipe to hop."
            className="block h-auto w-full touch-none select-none border-[3px] border-border"
            style={{ imageRendering: "pixelated", aspectRatio: `${W}/${H}` }}
            onPointerDown={(e) => {
              if (swipe.current) return;
              capturePointer(e);
              swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const start = swipe.current;
              if (!start || start.id !== e.pointerId) return;
              swipe.current = null;
              const dx = e.clientX - start.x,
                dy = e.clientY - start.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
              move(
                Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up",
              );
            }}
            onPointerCancel={(pointer) => {
              if (swipe.current?.id === pointer.pointerId) swipe.current = null;
            }}
            onContextMenu={(e) => e.preventDefault()}
          />
          {hud.phase === "playing" && hud.couches > 0 && (
            <Milestone key={hud.couches} quick>
              HOME {hud.couches}/4!
            </Milestone>
          )}
          {hud.phase !== "playing" && (
            <div
              role="status"
              className={`absolute inset-x-1 top-[32%] flex flex-col items-center gap-3 bg-ink/90 px-2 py-3 text-center ${hud.phase === "ready" ? "pointer-events-none" : ""}`}
            >
              {hud.phase === "ready" ? (
                <>
                  <p className="font-pixel text-[10px] text-neon-yellow">THE COUCH IS CALLING</p>
                  <p className="font-term text-xl text-px-white">Press an arrow to hop</p>
                </>
              ) : hud.phase === "clear" ? (
                <>
                  <ResultTitle outcome="clear" detail={`SCORE ${score}`}>
                    HOME SWEET HOME!
                  </ResultTitle>
                  <button type="button" className="pixel-btn" onClick={play}>
                    Next level
                  </button>
                </>
              ) : (
                <>
                  <ResultTitle outcome="loss" detail={`SCORE ${score}`}>
                    GAME OVER
                  </ResultTitle>
                  <p className="font-term text-xl text-px-white">{hud.quip}</p>
                  <button type="button" className="pixel-btn" onClick={play}>
                    Play again
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <span className="sr-only" data-testid="hopper-position">
        {hud.position}
      </span>
      <span className="sr-only" data-testid="hopper-camera">
        {hud.view}
      </span>
      <div className="road-controls grid grid-cols-3 gap-2" role="group" aria-label="Hop controls">
        {controls.map(({ dir, glyph }, i) => (
          <button
            type="button"
            key={dir}
            aria-label={`Hop ${dir}`}
            onClick={() => move(dir)}
            className="pixel-btn h-12 w-full touch-manipulation p-0"
            style={{ gridColumn: i === 0 ? 2 : i, gridRow: i === 0 ? 1 : 2 }}
          >
            <span className="font-sans text-xl">{glyph}</span>
          </button>
        ))}
      </div>
      {hud.quip && hud.phase === "playing" && (
        <p className="text-center font-term text-lg text-neon-yellow">{hud.quip}</p>
      )}
    </GamePanel>
  );
}
