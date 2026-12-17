import type { GameProps } from "../types";
import { PixelIcon } from "./PixelIcon";

function PlayerSide({ label, flipped }: { label: string; flipped?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center gap-3 border-neon-yellow/60 bg-secondary/60 px-4 py-4 ${
        flipped ? "rotate-180 border-t-[3px]" : "border-t-[3px]"
      }`}
    >
      <span className="font-pixel text-[10px] text-neon-yellow">{label}</span>
      <span className="font-term text-lg text-muted-foreground">controls go here</span>
    </div>
  );
}

/**
 * Stand-in shown until a game is built. Each game file renders this for now and
 * will swap it for the real game, keeping the same props.
 */
export function GamePlaceholder({ game, score, setScore }: GameProps) {
  const twoPlayer = game.players === 2;

  return (
    <div
      className="pixel-panel flex w-full flex-1 flex-col"
      style={{ borderColor: `var(--neon-${game.color})` }}
    >
      {twoPlayer && <PlayerSide label="PLAYER 2" flipped />}

      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-5 py-8 text-center">
        <PixelIcon grid={game.icon} className="h-28 w-28 sm:h-36 sm:w-36" />
        <p className="blink font-pixel text-sm text-neon-yellow sm:text-base">COMING SOON</p>
        <p className="max-w-sm text-base text-foreground/90">{game.tagline}</p>
        <p className="font-term text-xl text-muted-foreground">
          {twoPlayer
            ? "2 players, one phone: one player on each side of the screen."
            : "1 player"}
        </p>
        <button
          type="button"
          className="pixel-btn"
          style={{ ["--btn" as string]: "var(--neon-green)" }}
          onClick={() => setScore(score + 10)}
        >
          Insert coin +10
        </button>
        <p className="max-w-xs text-xs text-muted-foreground">
          Test button: adds points so you can try the score and high score.
        </p>
      </div>

      {twoPlayer && <PlayerSide label="PLAYER 1" />}
    </div>
  );
}
