import { playSound } from "./shared/sound";
import { ResultTitle, Milestone, Burst } from "./shared/Celebration";
import { mergeEffects } from "./neon2048/celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useCallback, useEffect, useRef, useState } from "react";
import { capturePointer } from "./shared/pointer";
import { createState, keepPlaying, move, type Direction, type State } from "./neon2048/engine";
import type { GameProps } from "./types";

const COLOURS = ["cyan", "blue", "green", "yellow", "orange", "pink", "violet", "red"];
const CONTROLS: readonly [Direction, string, string][] = [
  ["left", "Move left", "←"],
  ["up", "Move up", "↑"],
  ["down", "Move down", "↓"],
  ["right", "Move right", "→"],
];
const KEYS: Record<string, Direction> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  a: "left",
  d: "right",
  w: "up",
  s: "down",
};

/** Slide equal numbers together; reach 2048, then keep going if you like. */
export default function Neon2048({ game, setScore }: GameProps) {
  const [state, setState] = useState<State | null>(null);
  const current = useRef<State | null>(null);
  const scoreSetter = useRef(setScore);
  scoreSetter.current = setScore;
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);

  const [effects, setEffects] = useState<ReturnType<typeof mergeEffects>>(null);
  const publish = useCallback((next: State, direction?: Direction) => {
    if (next === current.current) return;
    const merge =
      direction && current.current ? mergeEffects(current.current, next, direction) : null;
    if (direction && next.phase === "playing")
      playSound(merge?.message ? "award" : merge ? "collect" : "tick");
    setEffects(merge);
    current.current = next;
    setState(next);
    scoreSetter.current(next.score);
  }, []);
  const act = useCallback(
    (direction: Direction) => {
      const before = current.current;
      if (before) publish(move(before, direction), direction);
    },
    [publish],
  );
  const restart = () => {
    touch.current = null;
    publish(createState());
  };

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    // Random tiles are dealt only after hydration, never during server rendering.
    const initial = createState();
    current.current = initial;
    setState(initial);
    const onKey = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.matches("input, textarea, select") || event.target.isContentEditable)
      )
        return;
      const direction = KEYS[event.key] ?? KEYS[event.key.toLowerCase()];
      if (!direction || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      act(direction);
    };
    keyboard.current = { down: onKey };
    return () => {
      keyboard.current = null;
    };
  }, [act]);

  return (
    <GamePanel
      instructions={
        <p className="max-w-md text-center text-xs leading-relaxed text-muted-foreground">
          Swipe the board, use the arrows below, or press arrow keys / WASD. Equal tiles merge; each
          merge adds the new tile’s value to your score. A new 2 or 4 appears after each move. Reach
          2048 to win, then keep playing for a higher score. No timer — plan your next move.
        </p>
      }
      controls={keyboard}
      bindings={state?.phase === "won" ? "K keep playing" : "Swipe / pad / arrows / WASD slide"}
      phase={state?.phase === "playing" && !state.moves ? "idle" : (state?.phase ?? "idle")}
      enter={() => {
        if (state?.phase !== "playing") restart();
      }}
      className="pixel-panel flex flex-1 flex-col items-center gap-4 px-3 py-5 sm:px-6"
      style={{ borderColor: `var(--neon-${game.color})` }}
    >
      <div className="flex w-full max-w-md items-center justify-between font-term text-xl sm:text-2xl">
        <span className="text-neon-yellow">TARGET 2048</span>
        <span className="text-neon-cyan" data-testid="2048-moves">
          MOVES {state?.moves ?? 0}
        </span>
      </div>
      <div className="game-stage">
        <div className="relative w-full max-w-[min(100cqh,36rem)]">
          <div
            role="grid"
            aria-label="2048 board"
            tabIndex={0}
            className="grid aspect-square w-full touch-none grid-cols-4 gap-2 [--stride:calc(100%+12px)] sm:[--stride:calc(100%+16px)] border-[3px] border-border bg-ink p-2 select-none focus-visible:outline-2 focus-visible:outline-neon-cyan sm:gap-3 sm:p-3"
            onPointerDown={(event) => {
              if (event.button !== 0 || touch.current) return;
              capturePointer(event);
              touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            }}
            onPointerUp={(event) => {
              const start = touch.current;
              if (!start || start.id !== event.pointerId) return;
              touch.current = null;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
              act(
                Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up",
              );
            }}
            onPointerCancel={() => {
              touch.current = null;
            }}
          >
            {Array.from({ length: 4 }, (_, row) => (
              <div role="row" className="contents" key={row}>
                {Array.from({ length: 4 }, (_, col) => {
                  const i = row * 4 + col;
                  const value = state?.board[i] ?? 0;
                  const sources = effects?.sources.get(i);
                  const tone = `var(--neon-${COLOURS[(Math.log2(value || 2) - 1) % COLOURS.length] ?? "yellow"})`;
                  return (
                    <div
                      role="gridcell"
                      key={sources ? `${col}-${state?.moves}` : col}
                      data-testid={`2048-cell-${i}`}
                      aria-label={`Row ${row + 1}, column ${col + 1}: ${value || "empty"}`}
                      className={`flex min-w-0 items-center justify-center border-2 bg-card font-term leading-none ${sources ? "arc-merge" : ""}`}
                      style={{
                        color: value ? tone : undefined,
                        borderColor: value ? tone : "var(--border)",
                        backgroundColor: value
                          ? `color-mix(in oklab, ${tone} 12%, var(--ink))`
                          : undefined,
                        boxShadow:
                          value && state?.fresh.includes(i)
                            ? `inset 0 0 16px color-mix(in oklab, ${tone} 30%, transparent)`
                            : undefined,
                        fontSize:
                          value >= 16384
                            ? "clamp(14px, min(5cqw,5cqh), 2rem)"
                            : "clamp(18px, min(8cqw,8cqh), 3rem)",
                      }}
                    >
                      {sources ? <span className="arc-digit">{value}</span> : value || ""}
                      {sources?.map((from) => (
                        <span
                          key={from}
                          aria-hidden="true"
                          className="arc-source"
                          style={{
                            ["--dx" as string]: `calc(${(from % 4) - col} * var(--stride))`,
                            ["--dy" as string]: `calc(${Math.floor(from / 4) - row} * var(--stride))`,
                          }}
                        >
                          {value / 2}
                        </span>
                      ))}
                      {effects?.message && effects.peak === value && sources && <Burst small />}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {effects?.message && state?.phase === "playing" && (
            <Milestone key={state.moves}>{effects.message}</Milestone>
          )}
          {state && state.phase !== "playing" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink/90 p-4 text-center">
              <ResultTitle
                outcome={state.phase === "won" ? "win" : "loss"}
                detail={`SCORE ${state.score}`}
              >
                {state.phase === "won" ? "2048 REACHED!" : "NO MOVES LEFT"}
              </ResultTitle>
              {state.phase === "won" && (
                <button
                  type="button"
                  className="pixel-btn"
                  data-key="k"
                  onClick={() => publish(keepPlaying(state))}
                >
                  Keep playing (K)
                </button>
              )}
              <button
                type="button"
                className="pixel-btn"
                onClick={restart}
                style={{ ["--btn" as string]: "var(--neon-green)" }}
              >
                Play again
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        role="group"
        aria-label="Slide controls"
        className="grid w-full max-w-md grid-cols-4 gap-2"
      >
        {CONTROLS.map(([direction, label, arrow]) => (
          <button
            type="button"
            key={direction}
            aria-label={label}
            className="pixel-btn h-12"
            disabled={!state || state.phase !== "playing"}
            onClick={() => act(direction)}
          >
            <span aria-hidden="true" className="font-sans text-2xl">
              {arrow}
            </span>
          </button>
        ))}
      </div>
    </GamePanel>
  );
}
