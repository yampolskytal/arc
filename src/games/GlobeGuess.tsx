import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { GamePanel } from "./shared/GamePanel";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import { SHAPE_SIZE, type Country } from "./globeGuess/countries";
import {
  HINT_AFTER,
  MAX_GUESSES,
  MAX_LEVEL,
  direction,
  distanceKm,
  findExact,
  pickCountry,
  pointsForWin,
  proximity,
  search,
  type Compass,
} from "./globeGuess/logic";

type Mode = "shape" | "flag";
type Status = "playing" | "won" | "lost";

const ARROWS: Record<Compass, string> = {
  N: "↑",
  NE: "↗",
  E: "→",
  SE: "↘",
  S: "↓",
  SW: "↙",
  W: "←",
  NW: "↖",
};

const LEVEL_NAMES = ["", "Famous countries", "Plus the big ones", "Every country"];

function Outline({ country, className }: { country: Country; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${SHAPE_SIZE} ${SHAPE_SIZE}`}
      role="img"
      aria-label="Outline of the country"
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={country.path} fill="var(--neon-cyan)" fillRule="evenodd" />
    </svg>
  );
}

function Flag({ country, className }: { country: Country; className?: string }) {
  return (
    <img
      src={`/flags/${country.code.toLowerCase()}.svg`}
      alt="Flag of the country"
      width={640}
      height={480}
      draggable={false}
      className={className}
    />
  );
}

/** Globe Guess: name the country from its outline or flag, with distance clues after each guess. */
export default function GlobeGuess(props: GameProps) {
  // The country is picked at random, so the game only starts in the browser:
  // a country picked while the page is prepared on the server would not match.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) {
    return (
      <div
        className="pixel-panel w-full flex-1"
        style={{ borderColor: `var(--neon-${props.game.color})` }}
      />
    );
  }
  return <GlobeGame {...props} />;
}

function GlobeGame({ game, score, setScore }: GameProps) {
  const [level, setLevel] = useState(1);
  const [mode, setMode] = useState<Mode>("shape");
  const played = useRef(new Set<string>());
  const [answer, setAnswer] = useState<Country>(() => {
    const first = pickCountry(1, played.current, Math.random);
    played.current.add(first.code);
    return first;
  });
  const [guesses, setGuesses] = useState<Country[]>([]);
  const [status, setStatus] = useState<Status>("playing");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const guessed = useMemo(() => new Set(guesses.map((g) => g.code)), [guesses]);
  const suggestions = status === "playing" ? search(query, 5, guessed) : [];
  const finished = status !== "playing";
  const showHint = finished || guesses.length >= HINT_AFTER;

  const deal = (nextLevel: number, keepScore: boolean) => {
    if (!keepScore) {
      played.current = new Set();
      setScore(0);
    }
    const next = pickCountry(nextLevel, played.current, Math.random);
    played.current.add(next.code);
    setAnswer(next);
    setGuesses([]);
    setStatus("playing");
    setQuery("");
    setMessage("");
  };

  const guess = (country: Country) => {
    if (finished) return;
    if (guessed.has(country.code)) {
      playSound("miss");
      setMessage(`Already tried ${country.name}`);
      return;
    }
    const next = [...guesses, country];
    setGuesses(next);
    setQuery("");
    if (country.code === answer.code) {
      const points = pointsForWin(next.length);
      setStatus("won");
      setScore(score + points);
      setMessage(`Correct! +${points}`);
    } else if (next.length >= MAX_GUESSES) {
      setStatus("lost");
      setMessage(`It was ${answer.name}`);
    } else {
      playSound(
        distanceKm(country, answer) < 500
          ? "power"
          : next.length === HINT_AFTER
            ? "collect"
            : "lock",
      );
      setMessage(next.length === HINT_AFTER ? "Hint unlocked!" : "");
      inputRef.current?.focus();
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    const exact = findExact(query);
    const only = suggestions.length === 1 ? suggestions[0] : undefined;
    const pick = exact ?? only;
    if (pick) guess(pick);
    else
      setMessage(
        suggestions.length > 1 ? "Pick a country from the list" : "No country by that name",
      );
  };

  const mainClue =
    mode === "shape" ? (
      <Outline country={answer} className="h-full w-full" />
    ) : (
      <Flag country={answer} className="h-auto w-full border-2 border-border" />
    );
  const hintClue =
    mode === "shape" ? (
      <Flag country={answer} className="h-auto w-full border-2 border-border" />
    ) : (
      <Outline country={answer} className="h-full w-full" />
    );

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Name the country in {MAX_GUESSES} guesses. Each miss shows how far away and which way the
          answer is, and after {HINT_AFTER} misses you get its{" "}
          {mode === "shape" ? "flag" : "outline"}. A win scores 600 down to 100 and keeps your run
          going; a miss ends it. Use − and + to pick how hard the countries are.
        </p>
      }
      bindings="Type country · Tap match / ENTER guess · Mode 1/2 · Level −/+"
      enterAction={status === "won" ? "play next country" : undefined}
      phase={finished ? status : guesses.length ? "playing" : "idle"}
      enter={() => {
        if (finished) deal(level, status === "won");
        requestAnimationFrame(() => inputRef.current?.focus());
      }}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-3 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${game.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2">
        <LevelPicker
          level={level}
          max={MAX_LEVEL}
          onPick={(next) => {
            setLevel(next);
            deal(next, false);
          }}
          testId="globe-level"
        />
        <div className="flex gap-2" role="group" aria-label="Guess from">
          {(
            [
              ["shape", "Outline"],
              ["flag", "Flag"],
            ] as const
          ).map(([id, label], index) => (
            <button
              key={id}
              data-key={index + 1}
              type="button"
              className="pixel-btn px-2 py-2 text-[8px]"
              style={{ ["--btn" as string]: mode === id ? "var(--neon-green)" : "var(--px-gray)" }}
              aria-pressed={mode === id}
              onClick={() => {
                setMode(id);
                deal(level, false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="font-term text-lg leading-none text-muted-foreground">{LEVEL_NAMES[level]}</p>

      <div className="game-stage">
        <div className="flex w-full max-w-sm items-center justify-center gap-3">
          <div
            className="flex aspect-square w-[min(58%,100cqh)] items-center justify-center border-[3px] border-border bg-ink p-2"
            data-testid="globe-clue"
          >
            {mainClue}
          </div>
          <div
            className="flex aspect-square w-[min(30%,60cqh)] items-center justify-center border-[3px] border-dashed border-border bg-ink p-1 text-center"
            data-testid="globe-hint"
          >
            {showHint ? (
              hintClue
            ) : (
              <span className="font-term text-base leading-tight text-muted-foreground">
                {mode === "shape" ? "Flag" : "Outline"} after {HINT_AFTER - guesses.length} more
              </span>
            )}
          </div>
        </div>
      </div>

      <p
        role={status === "playing" ? "status" : undefined}
        data-testid="globe-message"
        className={`min-h-6 text-center font-term text-xl leading-none ${
          status === "lost" ? "text-neon-red" : "text-neon-yellow"
        }`}
      >
        {finished ? (
          <ResultTitle
            outcome={status === "won" ? "win" : "loss"}
            detail={`${message} · ${score} PTS`}
          >
            {status === "won" ? "FOUND IT!" : "GAME OVER"}
          </ResultTitle>
        ) : (
          message
        )}
      </p>

      {finished ? (
        <div className="flex flex-col items-center gap-3">
          <p className="font-pixel text-xs text-neon-cyan" data-testid="globe-answer">
            {answer.name.toUpperCase()}
          </p>
          <button
            type="button"
            className="pixel-btn"
            style={{ ["--btn" as string]: "var(--neon-green)" }}
            onClick={() => deal(level, status === "won")}
          >
            {status === "won" ? "Next country" : "New game"}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="relative flex w-full max-w-sm gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                playSound("tick");
                setQuery(event.target.value);
                setMessage("");
              }}
              aria-label="Type a country"
              placeholder="TYPE A COUNTRY"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              className="w-full border-[3px] border-border bg-ink px-3 py-2 font-term text-xl uppercase leading-none text-foreground outline-hidden placeholder:text-muted-foreground focus:border-neon-yellow"
            />
            {suggestions.length > 0 && (
              <ul
                aria-label="Matching countries"
                className="absolute inset-x-0 top-full z-10 mt-1 border-[3px] border-border bg-ink"
              >
                {suggestions.map((country) => (
                  <li key={country.code}>
                    <button
                      type="button"
                      className="block w-full truncate px-3 py-2 text-left font-term text-xl leading-none uppercase hover:bg-secondary focus-visible:bg-secondary"
                      onClick={() => guess(country)}
                    >
                      {country.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="submit"
            className="pixel-btn shrink-0 px-3"
            style={{ ["--btn" as string]: "var(--neon-green)" }}
          >
            Guess
          </button>
        </form>
      )}

      <ol aria-label="Guesses" className="flex w-full max-w-sm flex-col gap-1">
        {Array.from({ length: MAX_GUESSES }, (_, i) => {
          const g = guesses[i];
          if (!g) {
            return (
              <li
                key={`empty-${i}`}
                className="h-8 border-2 border-dashed border-border opacity-40"
              />
            );
          }
          const right = g.code === answer.code;
          const km = distanceKm(g, answer);
          return (
            <li
              key={g.code}
              className={`grid h-8 grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-2 px-2 font-term text-lg leading-none ${
                right ? "border-neon-green text-neon-green" : "border-border"
              }`}
            >
              <span className="truncate uppercase">{g.name}</span>
              <span>{right ? "" : `${km.toLocaleString("en-US")} km`}</span>
              <span
                className="font-sans text-base font-bold"
                aria-label={right ? "Correct" : `Go ${direction(g, answer)}`}
              >
                {right ? "✔" : ARROWS[direction(g, answer)]}
              </span>
              <span className="w-10 text-right text-neon-yellow">{proximity(km)}%</span>
            </li>
          );
        })}
      </ol>
    </GamePanel>
  );
}
