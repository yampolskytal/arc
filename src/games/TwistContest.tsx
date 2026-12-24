import { playSound, useSound, toggleSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useCallback, useEffect, useRef, useState } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import { SongClock } from "./twistContest/song";
import { Diner, GoldenTrophy } from "./twistContest/art";
import {
  BEAT,
  LEAD_IN,
  MAX_LEVEL,
  MISS_LIMIT,
  eliminated,
  winner,
  HIT_WINDOW,
  poseAt,
  advance,
  createState,
  hit,
  result,
  start,
  trophy,
  type Lane,
} from "./twistContest/engine";

const ARROWS = ["←", "↑", "↓", "→"] as const;
const NAMES = ["left", "up", "down", "right"] as const;
const TONES = ["cyan", "yellow", "pink", "green"] as const;
const KEY_MAP: Record<string, [0 | 1, Lane]> = {
  ArrowLeft: [0, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, 2],
  ArrowRight: [0, 3],
  a: [1, 0],
  w: [1, 1],
  s: [1, 2],
  d: [1, 3],
};

/** An original diner dance-off; one player at each end of the phone. */
export default function TwistContest({ setScore }: GameProps) {
  const [initial] = useState(() => createState());
  const state = useRef(initial);
  const [, redraw] = useState(0);
  const [song] = useState(() => new SongClock());
  const scoreSetter = useRef(setScore);
  scoreSetter.current = setScore;
  const { enabled: soundOn } = useSound();

  const sync = useCallback(() => {
    const contest = state.current;
    if (contest.phase === "playing") {
      const [a, b] = contest.players;
      const misses = a.misses + b.misses;
      advance(contest, song.read() - contest.time);
      if (contest.phase !== "playing") song.stop();
      else if (a.misses + b.misses > misses) playSound("miss", 0.45);
    }
  }, [song]);
  const press = useCallback(
    (id: 0 | 1, lane: Lane) => {
      const contest = state.current;
      if (song.paused || contest.phase !== "playing" || (id === 1 && contest.solo)) return;
      sync();
      const previous = contest.players[id].score;
      const player = contest.players[id];
      const hits = player.hits,
        misses = player.misses;
      hit(contest, id, lane);
      if (contest.phase !== "playing") song.stop();
      else if (player.hits > hits && player.combo % 5 === 0) playSound("award", 0.65);
      else if (player.misses > misses || player.judgment === "OFF BEAT") playSound("miss", 0.45);
      if (contest.players[id].score !== previous)
        scoreSetter.current(Math.max(...contest.players.map((p) => p.score)));
      redraw((n) => n + 1);
    },
    [sync, song],
  );
  const load = (level: number, solo: boolean) => {
    state.current = createState(level, solo);
    song.stop();
    setScore(0);
    redraw((n) => n + 1);
  };
  const begin = () => {
    if (state.current.phase !== "ready") return;
    song.start();
    start(state.current);
    redraw((n) => n + 1);
  };
  const playAgain = () => {
    load(state.current.level, state.current.solo);
    begin();
  };
  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    song.preload();
    const help = document.querySelector("#how-to-play");
    const pauseChanged = () => {
      if (state.current.phase !== "playing") return;
      if (document.hidden || help?.hasAttribute("open")) song.pause();
      else song.resume();
    };
    const observer = new MutationObserver(pauseChanged);
    if (help) observer.observe(help, { attributes: true, attributeFilter: ["open"] });
    document.addEventListener("visibilitychange", pauseChanged);
    const leave = () => song.pause();
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", pauseChanged);
    let frame = 0;
    const tick = () => {
      if (state.current.phase === "playing" && !song.paused) {
        sync();
        redraw((n) => n + 1);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const key = (event: KeyboardEvent) => {
      const mapped = KEY_MAP[event.key] ?? KEY_MAP[event.key.toLowerCase()];
      if (!mapped || event.repeat || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      press(...mapped);
    };
    keyboard.current = { down: key };
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", pauseChanged);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", pauseChanged);
      song.stop();
      cancelAnimationFrame(frame);
      keyboard.current = null;
    };
  }, [press, sync, song]);

  const game = state.current;

  const victor = winner(game);
  const difficulty = game.notes[Math.max(0, game.current)]?.difficulty ?? game.level;
  const side = (id: 0 | 1) => {
    const player = game.players[id];
    const missed = ["MISS", "OFF BEAT"].includes(player.judgment);
    return (
      <div
        className={`twist-strip player-${id + 1}`}
        role="group"
        aria-label={`Player ${id + 1} dance pad`}
      >
        <div className="twist-points">
          <b>
            P{id + 1} {String(player.score).padStart(5, "0")}
          </b>
          <span
            key={player.combo}
            className={player.combo > 0 && player.combo % 5 === 0 ? "arc-streak" : ""}
            data-testid={`twist-combo-${id}`}
          >
            ×{player.combo}
          </span>
          <span
            data-testid={`twist-judgment-${id}`}
            className={missed ? "text-neon-red" : "text-neon-yellow"}
          >
            {player.judgment}
          </span>
          <span className="twist-streak" data-testid={`twist-streak-${id}`}>
            MISS STREAK {player.missStreak}/{MISS_LIMIT}
          </span>
        </div>
        <div className="twist-track" aria-label={`Player ${id + 1} approaching arrows`}>
          <i />
          {game.phase === "ready" && <em>{id === 0 ? "← ↑ ↓ →" : "A W S D"}</em>}
          {game.notes.map((note, i) => {
            const away = note.time - game.time;
            if (
              game.phase !== "playing" ||
              away > note.travel ||
              away < -HIT_WINDOW ||
              player.results[i] !== "pending"
            )
              return null;
            const lanes = note.partner === undefined ? [note.lane] : [note.lane, note.partner];
            return (
              <div
                key={i}
                className={lanes.length === 2 ? "twist-note linked" : "twist-note"}
                style={{ left: `${22 + (78 * away) / note.travel}%` }}
              >
                {lanes.map((lane) => (
                  <b key={lane} style={{ color: `var(--neon-${TONES[lane]})` }}>
                    {player.partial?.index === i && player.partial.lane === lane
                      ? "✓"
                      : ARROWS[lane]}
                  </b>
                ))}
              </div>
            );
          })}
        </div>
        <div className="twist-pads">
          {ARROWS.map((arrow, lane) => (
            <button
              key={arrow}
              type="button"
              aria-label={`Player ${id + 1} ${NAMES[lane]}`}
              disabled={game.phase !== "playing"}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                press(id, lane as Lane);
              }}
              onClick={(event) => {
                if (event.detail === 0) press(id, lane as Lane);
              }}
              style={{ color: `var(--neon-${TONES[lane]})` }}
            >
              {arrow}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <GamePanel
      instructions={
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Follow the beat and hit each arrow at the gold marker. Open help to pause. P1 dances on
          the left, P2 on the right. P1: arrow keys; P2: WASD, or tap your own four arrows. Two
          players hold opposite ends of one phone. Perfect hits score 100, good hits 60, plus combo
          bonuses. The high score is the best individual score. Level − / + changes the starting
          difficulty. Linked arrows need both keys within 90 ms. Seven consecutive misses eliminate
          you. Each pair scores once, using the less accurate press.
        </p>
      }
      controls={keyboard}
      bindings={
        game.solo
          ? "Tap / P1 ← ↑ ↓ → · Mode P · Sound M · Level −/+"
          : "Tap / P1 ← ↑ ↓ → · P2 A W S D · Mode P · Sound M · Level −/+"
      }
      phase={game.phase}
      enter={game.phase === "over" ? playAgain : begin}
      data-phase={game.phase}
      className="dance-contest pixel-panel flex flex-1 flex-col gap-2 p-2 sm:gap-3 sm:p-3"
      style={{ borderColor: "var(--neon-red)" }}
    >
      <div className="twist-switches">
        <LevelPicker
          level={game.level}
          max={MAX_LEVEL}
          onPick={(level) => load(level, game.solo)}
          testId="twist-level"
        />
        <div className="twist-clock">
          <span data-testid="twist-difficulty">STAGE {difficulty}</span>
          <span data-testid="twist-time">
            {game.phase === "ready"
              ? "48 BEATS"
              : game.phase === "playing" && game.time < LEAD_IN
                ? Math.ceil(LEAD_IN - game.time)
                : `${Math.ceil(game.duration - game.time)}s`}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="pixel-btn px-2"
            data-key="p"
            onClick={() => load(game.level, !game.solo)}
          >
            {game.solo ? "1P" : "2P"}
          </button>
          <button
            type="button"
            className="pixel-btn px-2"
            aria-pressed={soundOn}
            data-key="m"
            onClick={toggleSound}
          >
            {soundOn ? "Sound on" : "Sound off"}
          </button>
        </div>
      </div>
      <div
        className="twist-screen"
        style={{
          ["--pulse" as string]:
            game.phase === "playing" && game.time >= LEAD_IN
              ? Math.max(0, 1 - ((game.time - LEAD_IN) % BEAT) / 0.18) * 0.14
              : 0,
        }}
      >
        {!game.solo && side(1)}
        <Diner
          one={poseAt(game.players[0].motion, game.time)}
          two={poseAt(game.players[1].motion, game.time)}
        />
        {side(0)}
        {game.phase === "ready" && (
          <button className="twist-start" type="button" onClick={begin}>
            ▶ Start contest
          </button>
        )}
      </div>
      {game.phase === "over" && (
        <div
          className="flex flex-col items-center gap-2 border-2 border-neon-yellow bg-ink p-3 text-center"
          data-testid="twist-results"
        >
          <ResultTitle
            outcome={
              game.solo
                ? !eliminated(game.players[0]) && trophy(game.players[0])
                  ? "win"
                  : "loss"
                : victor === null
                  ? "draw"
                  : "win"
            }
          >
            {result(game)}
          </ResultTitle>
          {game.players.slice(0, game.solo ? 1 : 2).map((player, id) => (
            <div key={id} className="flex items-center gap-3 font-term text-xl">
              {!eliminated(player) && trophy(player) && <GoldenTrophy />}
              <span>
                P{id + 1} {victor === null ? "" : victor === id ? "WINNER" : "LOSER"} ·{" "}
                {player.hits}/{player.hits + player.misses} · {player.score} points
                <br />
                {eliminated(player)
                  ? "7 MISSES"
                  : trophy(player)
                    ? "GOLDEN TROPHY!"
                    : "Practice makes groove"}
              </span>
            </div>
          ))}
          <button type="button" className="pixel-btn" onClick={playAgain}>
            Play again
          </button>
        </div>
      )}
    </GamePanel>
  );
}
