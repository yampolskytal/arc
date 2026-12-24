import { playSound } from "@/games/shared/sound";
import { Link } from "@tanstack/react-router";
import { Suspense, useEffect, useCallback, useRef, useState } from "react";
import { GAME_COMPONENTS } from "@/games/components";
import { NAME_MAX, useHighScore, usePlayerName } from "@/games/highScore";
import type { GameMeta } from "@/games/types";

function Stat({
  label,
  value,
  tone,
  sub,
}: {
  label: string;
  value: number;
  tone: string;
  sub?: string;
}) {
  return (
    <div className="pixel-panel min-w-0 px-3 py-2 text-center">
      <div className="font-pixel text-[8px] text-muted-foreground">{label}</div>
      <div className={`font-term text-3xl leading-none ${tone}`} data-testid={`stat-${label}`}>
        {value}
      </div>
      {sub !== undefined && (
        <div
          className="max-w-24 truncate font-term text-base leading-none text-neon-cyan"
          data-testid={`stat-${label}-name`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

/** Full-screen frame around one game: back button, score, high score with name, restart. */
export function GameShell({ game }: { game: GameMeta }) {
  const [score, setScoreState] = useState(0);
  const [round, setRound] = useState(0);
  // True while the high score was set in the current run, so the name box edits it.
  const [holdsRecord, setHoldsRecord] = useState(false);
  const { high, submit, rename } = useHighScore(game.id);
  const [player, setPlayer] = usePlayerName();
  const playerRef = useRef(player);
  playerRef.current = player;
  const Game = GAME_COMPONENTS[game.id];

  const setScore = useCallback(
    (next: number) => {
      setScoreState(next);
      if (next === 0) setHoldsRecord(false);
      else if (submit(next, playerRef.current)) setHoldsRecord(true);
    },
    [submit],
  );

  useEffect(() => {
    if (holdsRecord) playSound("power");
  }, [holdsRecord]);
  const changeName = (raw: string) => {
    setPlayer(raw);
    if (holdsRecord) rename(raw);
  };

  const restart = () => {
    setScoreState(0);
    setHoldsRecord(false);
    setRound((r) => r + 1);
  };

  const needsName = holdsRecord && player.trim() === "";

  return (
    <div
      data-game={game.id}
      className={`cabinet mx-auto flex min-h-dvh w-full flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6 ${game.id === "road-hopper" ? "road-shell max-w-4xl" : "max-w-3xl"}`}
    >
      <header className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Link to="/" className="pixel-btn justify-self-start">
            <span className="font-sans text-lg font-bold leading-none">←</span> Back
            <span className="hidden sm:inline"> to Arcade</span>
          </Link>
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.blur();
              restart();
            }}
            className="pixel-btn shrink-0"
            style={{ ["--btn" as string]: "var(--neon-pink)" }}
          >
            Restart
          </button>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3">
          <h1
            className="min-w-0 font-pixel text-sm leading-relaxed sm:text-lg"
            style={{
              color: `var(--neon-${game.color})`,
              textShadow: `0 0 12px var(--neon-${game.color})`,
            }}
          >
            {game.title}
            <button
              type="button"
              className="help-key"
              aria-label="How to play (?)"
              onClick={() => document.querySelector<HTMLDialogElement>("#how-to-play")?.showModal()}
            >
              ?
            </button>
          </h1>
          <Stat label="SCORE" value={score} tone="text-foreground" />
          <Stat
            label="HIGH"
            value={high.score}
            tone="text-neon-yellow"
            sub={high.score > 0 ? high.name || "NO NAME" : "---"}
          />
        </div>

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <label htmlFor="player-name" className="font-pixel text-[9px] text-muted-foreground">
            PLAYER
          </label>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <input
              id="player-name"
              value={player}
              onChange={(event) => changeName(event.target.value)}
              maxLength={NAME_MAX}
              placeholder="YOUR NAME"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={`h-10 w-44 max-w-full border-[3px] bg-card px-2 font-term text-2xl uppercase leading-none text-neon-cyan outline-hidden placeholder:text-muted-foreground/70 focus:border-neon-cyan ${
                needsName ? "border-neon-yellow" : "border-border"
              }`}
            />
            {holdsRecord && (
              <span
                className="arc-record font-pixel text-[9px] leading-relaxed text-neon-yellow"
                role="status"
              >
                <span className="blink">★</span> NEW HIGH SCORE!
                {needsName ? " TYPE YOUR NAME" : ""}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <Suspense
          fallback={
            <div className="pixel-panel flex flex-1 items-center justify-center">
              <span className="blink font-pixel text-xs text-primary">LOADING...</span>
            </div>
          }
        >
          {Game ? <Game key={round} game={game} score={score} setScore={setScore} /> : null}
        </Suspense>
      </main>
    </div>
  );
}
