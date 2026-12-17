import { Link } from "@tanstack/react-router";
import { Suspense, useCallback, useState } from "react";
import { GAME_COMPONENTS } from "@/games/components";
import { useHighScore } from "@/games/highScore";
import type { GameMeta } from "@/games/types";

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="pixel-panel min-w-0 px-3 py-2 text-center">
      <div className="font-pixel text-[8px] text-muted-foreground">{label}</div>
      <div className={`font-term text-3xl leading-none ${tone}`} data-testid={`stat-${label}`}>
        {value}
      </div>
    </div>
  );
}

/** Full-screen frame around one game: back button, score, high score, restart. */
export function GameShell({ game }: { game: GameMeta }) {
  const [score, setScoreState] = useState(0);
  const [round, setRound] = useState(0);
  const [high, submitHigh] = useHighScore(game.id);
  const Game = GAME_COMPONENTS[game.id];

  const setScore = useCallback(
    (next: number) => {
      setScoreState(next);
      submitHigh(next);
    },
    [submitHigh],
  );

  const restart = () => {
    setScoreState(0);
    setRound((r) => r + 1);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Link to="/" className="pixel-btn justify-self-start">
            <span className="font-sans text-lg font-bold leading-none">←</span> Back to Arcade
          </Link>
          <button
            type="button"
            onClick={restart}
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
          </h1>
          <Stat label="SCORE" value={score} tone="text-foreground" />
          <Stat label="HIGH" value={high} tone="text-neon-yellow" />
        </div>
      </header>

      <main className="flex flex-1 flex-col">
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
