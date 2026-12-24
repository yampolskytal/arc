import { playSound } from "./shared/sound";
import { ResultTitle, Milestone } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import { capturePointer } from "./shared/pointer";
import type { GameProps } from "./types";
import {
  position,
  BOSS_W,
  H,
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

// Imperial silhouettes stay inside the original 12 × 8 collision boxes.
const INTERCEPTOR = [
  "x..........x",
  ".x........x.",
  "..x..gg..x..",
  "..x.gccg.x..",
  "..xxxccxxx..",
  "..x..gg..x..",
  ".x........x.",
  "x..........x",
] as const;
const TIE_ADVANCED = [
  ".xx......xx.",
  "xx........xx",
  "xx...gg...xx",
  "xx..gccg..xx",
  "xxxxxccxxxxx",
  "xx...gg...xx",
  "xx........xx",
  ".xx......xx.",
] as const;
const TIE_FIGHTER = [
  "xx........xx",
  "xg...gg...gx",
  "xg..gccg..gx",
  "xxxxxccxxxxx",
  "xxxxxccxxxxx",
  "xg..gccg..gx",
  "xg...gg...gx",
  "xx........xx",
] as const;
const ARMOR = [
  "..xxxxxxxx..",
  ".xggggggggx.",
  "xxggxxxxggxx",
  "xxgggccgggxx",
  "xxxxxxxxxxxx",
  ".xxgxxxxgxx.",
  ".xx......xx.",
  "..x......x..",
];
const DART = [
  "xx........xx",
  ".xx......xx.",
  "..xx.gg.xx..",
  "...xxxxxx...",
  "....xxxx....",
  ".....xx.....",
  ".....xx.....",
  "............",
];
const BOSS = [
  "...xx....xxxx....xx...",
  "..xxxx..xxxxxx..xxxx..",
  "..xggxxxxxxxxxxxxggx..",
  ".xxxgggxxxxxxxxgggxxx.",
  "xxxxxxxxxccccxxxxxxxxx",
  "xxggxxxxxxxxxxxxxxggxx",
  "xx..ggggxxxxxxgggg..xx",
  ".x..xx..xxxxxx..xx..x.",
  "....rr...xxxx...rr....",
  "..........rr..........",
];
const SHIP = [
  "x.....x.....x",
  "x.....x.....x",
  ".x....x....x.",
  "..xr.xxx.rx..",
  "...xxxcxxx...",
  "..xr.xxx.rx..",
  ".x...gxg...x.",
  "x....r.r....x",
] as const;
const UFO = [
  ".........xx.....",
  "......xxxxxx....",
  "...xxxxxxxxxx...",
  "xxxxxxxxgxxxxx..",
  "...xxxxgggxxxxx.",
  "......xxxxxxccxx",
  ".........xx.....",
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
  laser: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: "#050817",
    white: token("--px-white"),
    gray: token("--px-gray"),
    top: token("--px-white"),
    mid: "#90a9e3",
    low: "#d1e4ff",
    ship: token("--px-white"),
    shield: token("--neon-cyan"),
    ufo: token("--px-gray"),
    bomb: token("--neon-green"),
    laser: token("--neon-red"),
  };
}

function sprite(
  ctx: CanvasRenderingContext2D,
  art: readonly string[],
  x: number,
  y: number,
  color: string,
  palette?: Palette,
) {
  const left = Math.round(x);
  const top = Math.round(y);
  art.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const ch = row.charAt(rx);
      if (ch === ".") continue;
      ctx.fillStyle =
        ch === "g"
          ? (palette?.gray ?? color)
          : ch === "c"
            ? (palette?.shield ?? color)
            : ch === "r"
              ? (palette?.laser ?? color)
              : color;
      ctx.fillRect(left + rx, top + ry, 1, 1);
    }
  });
}

const designs = {
  basic: TIE_FIGHTER,
  fast: DART,
  armor: ARMOR,
  gunner: TIE_ADVANCED,
  zigzag: INTERCEPTOR,
};
function draw(ctx: CanvasRenderingContext2D, state: State, p: Palette, now: number) {
  ctx.fillStyle = p.ink;
  ctx.fillRect(0, 0, W, H);

  // A distant Death Star: scenery only, behind every ship and shot.
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = p.gray;
  ctx.beginPath();
  ctx.arc(147, 146, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.ink;
  ctx.fillRect(119, 144, 56, 3);
  ctx.beginPath();
  ctx.arc(138, 134, 8, 0, Math.PI * 2);
  ctx.fill();
  for (let y = 125; y < 169; y += 7) ctx.fillRect(146, y, 15, 1);
  ctx.restore();

  // Starfield
  ctx.fillStyle = p.gray;
  for (let i = 0; i < 136; i += 1) {
    if ((i + Math.floor(now / 600)) % 9 === 0) continue;
    ctx.fillStyle = i % 11 === 0 ? "#fff3c7" : i % 3 ? "#34406a" : "#647aba";
    ctx.fillRect((i * 73 + 11) % W, (i * 151 + 7) % (H - 30), 1, 1);
  }

  const colors = { basic: p.low, fast: p.white, armor: p.gray, gunner: p.mid, zigzag: p.top };
  state.alive.forEach((alive, i) => {
    if (!alive) return;
    const { x, y } = position(state, i);
    const ship = state.fleet[i]!;
    sprite(ctx, designs[ship.kind], x, y, ship.flash ? p.white : colors[ship.kind], p);
  });
  const boss = state.boss;
  if (boss) {
    ctx.save();
    ctx.translate(Math.round(boss.x), Math.round(boss.y));
    ctx.scale(2, 2);
    sprite(ctx, BOSS, 0, 0, boss.flash ? p.white : p.mid, p);
    ctx.restore();
    ctx.fillStyle = p.gray;
    ctx.fillRect(W / 2 - BOSS_W, 6, 2 * BOSS_W, 4);
    ctx.fillStyle = p.laser;
    ctx.fillRect(W / 2 - BOSS_W, 6, Math.ceil((2 * BOSS_W * boss.hp) / boss.max), 4);
  }

  if (state.ufo) sprite(ctx, UFO, state.ufo.x, UFO_Y, p.ufo, p);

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
  if (state.phase !== "over" && !blink) sprite(ctx, SHIP, state.player.x, PLAYER_Y, p.ship, p);

  for (const shot of state.bullets) {
    const x = Math.round(shot.x),
      y = Math.round(shot.y);
    ctx.fillStyle = "#ff254d80";
    ctx.fillRect(x - 1, y, 3, 5);
    ctx.fillStyle = "#ffe1aa";
    ctx.fillRect(x, y, 1, 4);
  }
  ctx.fillStyle = p.bomb;
  for (const bomb of state.bombs) {
    const x = Math.round(bomb.x);
    const y = Math.round(bomb.y);
    ctx.fillRect(x, y, 1, 4);
    ctx.fillRect(x - 1, y + 3, 3, 1);
  }

  for (const blast of state.blasts) sprite(ctx, BLAST, blast.x, blast.y, p.white);

  // Rebel base perimeter.
  ctx.fillStyle = p.shield;
  ctx.fillRect(0, H - 3, W, 1);
}

interface Hud {
  wave: number;
  lives: number;
  phase: Phase;
}

/** Star Wars: an X-wing against the descending Imperial fleet. */
export default function StarDefenders({ game: meta, score, setScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  if (stateRef.current === null) stateRef.current = createState();
  const [event, setEvent] = useState<{ label: string; id: number } | null>(null);
  const started = useRef(false);
  const startWave = useRef(1);
  const dragging = useRef(false);
  const keys = useRef({ left: false, right: false });
  const [hud, setHud] = useState<Hud>({ wave: 1, lives: 3, phase: "ready" });

  const hold = (key: "left" | "right", down: boolean) => {
    if (stateRef.current?.phase === "over") return;
    keys.current[key] = down;
    if (down) started.current = true;
  };

  const startAt = (wave: number, play: boolean) => {
    keyboard.current?.release?.();
    startWave.current = wave;
    stateRef.current = createState(wave);
    setEvent(null);
    started.current = play;
    setScore(0);
  };

  /** The ship follows a finger dragged across the playfield. */
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    const state = stateRef.current;
    if (!state || state.phase === "over") return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W - PLAYER_W / 2;
    state.player.x = Math.max(2, Math.min(W - PLAYER_W - 2, x));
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

      if (started.current && state.phase === "playing") {
        const k = keys.current;
        const { wave, score, lives, impacts } = state;
        const cooldown = state.player.cooldown;
        step(state, dt, { move: (k.right ? 1 : 0) - (k.left ? 1 : 0), fire: true }, Math.random);
        if (state.lives < lives) playSound("hit");
        else if (wave !== state.wave)
          playSound(state.boss ? "boss" : wave % 5 === 0 ? "award" : "clear");
        else if (state.score > score) playSound("blast");
        else if (state.impacts !== impacts) playSound("brick");
        else if (state.player.cooldown > cooldown) playSound("shoot");
        if (wave !== state.wave)
          setEvent({ label: wave % 5 === 0 ? "BOSS DEFEATED!" : `WAVE ${wave} CLEAR!`, id: wave });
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
      dragging.current = false;
      keys.current = { left: false, right: false };
    };
    keyboard.current = { down: onKey, up: onKey, release: release };
    return () => {
      cancelAnimationFrame(frame);
      keyboard.current = null;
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
    <GamePanel
      startCue={hud.wave % 5 === 0 ? "boss" : "start"}
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Your X-wing fires red lasers automatically. Slide to aim, or use ◀ ▶ / arrow keys. Defend
          the Rebel base from TIE fighters; the passing Star Destroyer scores 100. Use − and + to
          jump to a harder wave. Dodge aimed shots and fast scouts. Heavy ships need three hits.
          Every fifth wave brings a boss.
        </p>
      }
      controls={keyboard}
      bindings="Drag / ◀ ▶ / ← → / A D steer · Auto-fire · Wave −/+"
      phase={hud.phase}
      enter={() => startAt(startWave.current, true)}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm items-center justify-between gap-2 border-b border-neon-yellow/40 pb-2 font-term text-lg leading-none">
        <span className="text-neon-yellow">REBEL SQUADRON</span>
        <span className="text-neon-cyan">
          {hud.wave % 5 === 0 ? "BOSS · AUTO-FIRE" : "X-WING · AUTO-FIRE"}
        </span>
      </div>
      <div className="flex w-full max-w-sm items-center justify-between gap-2 font-term text-xl leading-none">
        <LevelPicker
          label="WAVE"
          level={hud.wave}
          max={MAX_START_WAVE}
          onPick={(wave) => startAt(wave, false)}
          testId="defenders-wave"
        />
        <span
          className="text-neon-red"
          aria-label={`${hud.lives} lives`}
          data-testid="defenders-lives"
        >
          {"♥".repeat(Math.max(0, hud.lives)) || "-"}
        </span>
      </div>

      <div className="game-stage">
        <div className="relative" style={{ width: `min(100%, calc(100cqh * ${W} / ${H}))` }}>
          {event && hud.phase !== "over" && <Milestone key={event.id}>{event.label}</Milestone>}
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label="Star Wars playfield"
            className="block h-auto w-full touch-none border-[3px] border-border select-none"
            style={{ imageRendering: "pixelated", aspectRatio: `${W} / ${H}` }}
            onPointerDown={(event) => {
              if (stateRef.current?.phase === "over") return;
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
                  <span className="space-title">STAR WARS</span>Slide to launch
                </p>
              ) : (
                <>
                  <ResultTitle outcome="loss" detail={`SCORE ${score}`}>
                    GAME OVER
                  </ResultTitle>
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
      </div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {pad("left", "Move left", "◀")}
        {pad("right", "Move right", "▶")}
      </div>
    </GamePanel>
  );
}
