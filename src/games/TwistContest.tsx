import { useEffect, useRef, useState } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import { Diner, GoldenTrophy } from "./twistContest/art";
import { MAX_LEVEL, NOTE_COUNT, advance, createState, hit, result, start, trophy, type Lane } from "./twistContest/engine";

const ARROWS = ["←", "↑", "↓", "→"] as const;
const NAMES = ["left", "up", "down", "right"] as const;
const TONES = ["cyan", "yellow", "pink", "green"] as const;
const KEY_MAP: Record<string, [0 | 1, Lane]> = {
  ArrowLeft: [0, 0], ArrowUp: [0, 1], ArrowDown: [0, 2], ArrowRight: [0, 3],
  a: [1, 0], w: [1, 1], s: [1, 2], d: [1, 3],
};

/** An original diner dance-off; one player at each end of the phone. */
export default function TwistContest({ setScore }: GameProps) {
  const state = useRef(createState());
  const [, redraw] = useState(0);
  const clock = useRef(0);
  const scoreSetter = useRef(setScore);
  scoreSetter.current = setScore;
  const sound = useRef(false);
  const [soundOn, setSoundOn] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const playedBeat = useRef(-1);

  const sync = () => {
    const now = performance.now();
    if (state.current.phase === "playing") advance(state.current, (now - clock.current) / 1000);
    clock.current = now;
  };
  const press = (id: 0 | 1, lane: Lane) => {
    sync();
    hit(state.current, id, lane);
    scoreSetter.current(Math.max(...state.current.players.map((p) => p.score)));
    redraw((n) => n + 1);
  };
  const load = (level: number, solo: boolean) => {
    state.current = createState(level, solo);
    playedBeat.current = -1;
    setScore(0);
    redraw((n) => n + 1);
  };
  const begin = () => {
    clock.current = performance.now();
    start(state.current);
    redraw((n) => n + 1);
  };
  const toggleSound = () => {
    if (!audio.current) audio.current = new AudioContext();
    void audio.current.resume();
    sound.current = !sound.current;
    setSoundOn(sound.current);
  };

  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      if (state.current.phase === "playing") {
        advance(state.current, (now - clock.current) / 1000);
        clock.current = now;
        const beat = Math.floor((state.current.time - 2) / state.current.beat);
        if (beat !== playedBeat.current) {
          playedBeat.current = beat;
          const ctx = audio.current;
          if (sound.current && ctx?.state === "running") {
            // A simple original synthesized beat, not a recording or borrowed song.
            const oscillator = ctx.createOscillator();
            const gain = ctx.createGain();
            oscillator.frequency.setValueAtTime(beat % 4 === 0 ? 180 : 110, ctx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
            oscillator.connect(gain); gain.connect(ctx.destination);
            oscillator.start(); oscillator.stop(ctx.currentTime + 0.11);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          }
        }
        redraw((n) => n + 1);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const key = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.matches("input, textarea, select") || target.isContentEditable)) return;
      const mapped = KEY_MAP[event.key] ?? KEY_MAP[event.key.toLowerCase()];
      if (!mapped || event.repeat || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const now = performance.now();
      if (state.current.phase === "playing") advance(state.current, (now - clock.current) / 1000);
      clock.current = now;
      hit(state.current, mapped[0], mapped[1]);
      scoreSetter.current(Math.max(...state.current.players.map((p) => p.score)));
      redraw((n) => n + 1);
    };
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key);
      if (audio.current) { void audio.current.close(); audio.current = null; }
    };
  }, []);

  const game = state.current;
  const side = (id: 0 | 1) => {
    const player = game.players[id];
    return (
      <section aria-label={`Player ${id + 1} dance pad`} className={`min-w-0 ${id === 1 ? "rotate-180" : ""}`}>
        <div className="flex items-center justify-between gap-2 font-term text-lg leading-none">
          <span className={id === 0 ? "text-neon-cyan" : "text-neon-pink"}>P{id + 1} · {player.score}</span>
          <span data-testid={`twist-combo-${id}`} className="text-neon-yellow">COMBO {player.combo}</span>
          <span data-testid={`twist-judgment-${id}`} className="text-neon-green">{player.judgment}</span>
        </div>
        <div className="relative mt-1 h-20 overflow-hidden border-2 border-border bg-ink sm:h-32" aria-label={`Player ${id + 1} approaching arrows`}>
          <div className="absolute inset-0 grid grid-cols-4">{TONES.map((tone) => <div key={tone} className="border-r border-border/50" />)}</div>
          <div className="absolute inset-x-0 bottom-4 border-t-2 border-neon-yellow" />
          {game.notes.map((note, i) => {
            const away = note.time - game.time;
            if (away > 1.8 || away < -0.18 || player.results[i] !== "pending") return null;
            return <span key={i} aria-hidden="true" className="absolute flex w-1/4 justify-center font-sans text-3xl font-bold leading-none"
              style={{ left: `${note.lane * 25}%`, top: `calc(${(1 - away / 1.8) * 100}% - 30px)`, color: `var(--neon-${TONES[note.lane]})` }}>{ARROWS[note.lane]}</span>;
          })}
        </div>
        <div className="mt-1 grid grid-cols-4 gap-1">
          {ARROWS.map((arrow, lane) => (
            <button key={arrow} type="button" aria-label={`Player ${id + 1} ${NAMES[lane]}`} disabled={game.phase !== "playing"}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault(); press(id, lane as Lane);
              }}
              onClick={(event) => { if (event.detail === 0) press(id, lane as Lane); }}
              className="pixel-btn h-10 touch-none px-1" style={{ ["--btn" as string]: `var(--neon-${TONES[lane]})` }}>
              <span className="font-sans text-2xl" aria-hidden="true">{arrow}</span>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="pixel-panel flex flex-1 flex-col gap-2 p-2 sm:gap-3 sm:p-3" style={{ borderColor: "var(--neon-red)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LevelPicker level={game.level} max={MAX_LEVEL} onPick={(level) => load(level, game.solo)} testId="twist-level" />
        <div className="flex gap-2">
          <button type="button" className="pixel-btn px-2" onClick={() => load(game.level, !game.solo)}>{game.solo ? "1 player" : "2 players"}</button>
          <button type="button" className="pixel-btn px-2" aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? "Sound on" : "Sound off"}</button>
        </div>
      </div>
      {!game.solo && side(1)}
      <Diner dancing={game.phase === "playing"} />
      <div className="flex items-center justify-between font-term text-lg text-neon-yellow">
        <span data-testid="twist-time">{game.phase === "ready" ? "48 BEATS" : `${Math.ceil(game.duration - game.time)}s LEFT`}</span>
        <span>{game.phase === "playing" && game.time < 2 ? "GET READY!" : "HIT 75% FOR GOLD"}</span>
      </div>
      {side(0)}
      {game.phase === "ready" && <button type="button" className="pixel-btn" onClick={begin} style={{ ["--btn" as string]: "var(--neon-red)" }}>Start contest</button>}
      {game.phase === "over" && (
        <div className="flex flex-col items-center gap-2 border-2 border-neon-yellow bg-ink p-3 text-center" data-testid="twist-results">
          <p role="status" className="font-pixel text-xs text-neon-yellow">{result(game)}</p>
          {game.players.slice(0, game.solo ? 1 : 2).map((player, id) => (
            <div key={id} className="flex items-center gap-3 font-term text-xl">
              {trophy(player) && <GoldenTrophy />}
              <span>P{id + 1}: {player.hits}/{NOTE_COUNT} · {player.score} points<br />{trophy(player) ? "GOLDEN TROPHY!" : "Practice makes groove"}</span>
            </div>
          ))}
          <button type="button" className="pixel-btn" onClick={() => load(game.level, game.solo)}>Play again</button>
        </div>
      )}
      {game.phase !== "playing" && <p className="text-center text-xs leading-relaxed text-muted-foreground">Hit each arrow as it meets the yellow line. P1: arrow keys; P2: WASD, or tap your own four arrows.
        Two players hold opposite ends of one phone. Perfect hits score 100, good hits 60, plus combo bonuses.
        The high score is the best individual score. Level − / + changes the tempo. Sound adds an original beat.</p>}
    </div>
  );
}