import { playSound } from "./shared/sound";
import { ResultTitle } from "./shared/Celebration";
import { GamePanel, type Controls } from "./shared/GamePanel";
import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./types";
import { ANSWERS } from "./wordGuess/answers";
import {
  MAX_GUESSES,
  WORD_LENGTH,
  isValidWord,
  keyboardStates,
  pointsForWin,
  scoreGuess,
  type LetterState,
} from "./wordGuess/logic";

type Status = "playing" | "won" | "lost";

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

const STATE_STYLE: Record<LetterState, string> = {
  correct: "border-neon-green bg-neon-green text-ink",
  present: "border-neon-yellow bg-neon-yellow text-ink",
  absent: "border-border bg-muted text-muted-foreground",
};

function pickAnswer(not?: string): string {
  let word = not;
  while (word === undefined || word === not) {
    word = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
  }
  return word;
}

/** Word Guess: find the secret five-letter word in six tries. */
export default function WordGuess({ game, score, setScore }: GameProps) {
  const [answer, setAnswer] = useState(() => pickAnswer());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [status, setStatus] = useState<Status>("playing");
  const [message, setMessage] = useState("");
  const [shake, setShake] = useState(0);

  const nextRound = () => {
    if (status === "lost") setScore(0);
    setAnswer(pickAnswer(answer));
    setGuesses([]);
    setCurrent("");
    setStatus("playing");
    setMessage("");
  };

  const reject = (text: string) => {
    playSound("miss");
    setMessage(text);
    setShake((n) => n + 1);
  };

  const press = (key: string) => {
    if (status !== "playing") {
      if (key === "enter") nextRound();
      return;
    }
    if (key === "back") {
      setCurrent(current.slice(0, -1));
      setMessage("");
      return;
    }
    if (key !== "enter") {
      if (current.length < WORD_LENGTH) {
        setCurrent(current + key);
        playSound("tick");
      }
      setMessage("");
      return;
    }
    if (current.length < WORD_LENGTH) return reject("Not enough letters");
    if (!isValidWord(current)) return reject("Not in word list");

    const next = [...guesses, current];
    setGuesses(next);
    setCurrent("");
    if (current === answer) {
      const points = pointsForWin(next.length);
      setStatus("won");
      setScore(score + points);
      setMessage(`Solved! +${points}`);
    } else if (next.length >= MAX_GUESSES) {
      setStatus("lost");
      setMessage(`The word was ${answer.toUpperCase()}`);
    } else {
      playSound([...current].some((letter, i) => answer[i] === letter) ? "collect" : "miss");
      setMessage("");
    }
  };

  // The physical keyboard always talks to the latest state.
  const pressRef = useRef(press);
  pressRef.current = press;

  const keyboard = useRef<Controls | null>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === "Enter") {
        event.preventDefault();
        pressRef.current("enter");
      } else if (event.key === "Backspace") {
        event.preventDefault();
        pressRef.current("back");
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        pressRef.current(event.key.toLowerCase());
      }
    };
    keyboard.current = { down: onKeyDown };
    return () => {
      keyboard.current = null;
    };
  }, []);

  const keys = keyboardStates(guesses, answer);
  const rows = Array.from({ length: MAX_GUESSES }, (_, r) => r);
  const cols = Array.from({ length: WORD_LENGTH }, (_, c) => c);

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Guess the 5-letter word in 6 tries. Green is the right spot, yellow is in the word but
          somewhere else. Fewer tries score more, and wins add up until you miss a word.
        </p>
      }
      controls={keyboard}
      bindings="Type / tap A–Z · BACKSPACE erase · ENTER guess"
      enterAction={status === "won" ? "play next word" : undefined}
      phase={status === "playing" && !current && !guesses.length ? "idle" : status}
      enter={() => {
        if (status !== "playing") nextRound();
      }}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-4 px-2 py-5 sm:px-6"
      style={{ borderColor: `var(--neon-${game.color})` }}
    >
      <div className="game-stage">
        <div className="flex flex-col gap-1.5" role="grid" aria-label="Guesses">
          {rows.map((r) => {
            const guess = guesses[r];
            const states = guess ? scoreGuess(guess, answer) : undefined;
            const isCurrent = r === guesses.length && status === "playing";
            const text = guess ?? (isCurrent ? current : "");
            const justRevealed = r === guesses.length - 1;
            return (
              <div
                key={isCurrent ? `row-${r}-${shake}` : `row-${r}`}
                role="row"
                className={`flex gap-1.5 ${isCurrent && shake > 0 && message ? "wg-shake" : ""}`}
              >
                {cols.map((c) => {
                  const letter = text.charAt(c);
                  const state = states?.[c];
                  const look = state
                    ? STATE_STYLE[state]
                    : letter
                      ? "border-foreground bg-card text-foreground"
                      : "border-border bg-card/60 text-foreground";
                  return (
                    <div
                      key={c}
                      role="gridcell"
                      data-state={state ?? (letter ? "typed" : "empty")}
                      aria-label={
                        letter ? `${letter.toUpperCase()}${state ? `, ${state}` : ""}` : "empty"
                      }
                      className={`flex h-[min(15cqw,calc((100cqh-30px)/6),4rem)] w-[min(15cqw,calc((100cqh-30px)/6),4rem)] items-center justify-center border-[3px] font-pixel text-base uppercase sm:text-xl ${look} ${
                        state && justRevealed ? "wg-flip" : ""
                      }`}
                      style={state && justRevealed ? { animationDelay: `${c * 110}ms` } : undefined}
                    >
                      {letter}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-11 flex-wrap items-center justify-center gap-3">
        <p
          role={status === "playing" ? "status" : undefined}
          className={`font-term text-2xl leading-none ${
            status === "won"
              ? "text-neon-green"
              : status === "lost"
                ? "text-neon-red"
                : "text-neon-yellow"
          }`}
        >
          {status === "playing" ? (
            message
          ) : (
            <ResultTitle
              outcome={status === "won" ? "win" : "loss"}
              detail={`${message} · ${score} PTS`}
            >
              {status === "won" ? "WORD SOLVED!" : "GAME OVER"}
            </ResultTitle>
          )}
        </p>
        {status !== "playing" && (
          <button
            type="button"
            onClick={nextRound}
            className="pixel-btn"
            style={{ ["--btn" as string]: "var(--neon-green)" }}
          >
            {status === "won" ? "Next word" : "New game"}
          </button>
        )}
      </div>

      <div className="flex w-full max-w-lg flex-col gap-1.5" aria-label="Keyboard">
        {KEY_ROWS.map((row, i) => (
          <div key={row} className="flex justify-center gap-1 sm:gap-1.5">
            {i === 2 && <Key label="ENTER" name="Enter" wide onPress={() => press("enter")} />}
            {row.split("").map((letter) => (
              <Key
                key={letter}
                label={letter}
                name={letter.toUpperCase()}
                state={keys[letter]}
                onPress={() => press(letter)}
              />
            ))}
            {i === 2 && <Key label="⌫" name="Delete" wide onPress={() => press("back")} />}
          </div>
        ))}
      </div>
    </GamePanel>
  );
}

function Key({
  label,
  name,
  state,
  wide,
  onPress,
}: {
  label: string;
  name: string;
  state?: LetterState | undefined;
  wide?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      data-wg-key=""
      data-state={state ?? "unused"}
      aria-label={name}
      onClick={onPress}
      className={`flex h-12 min-w-0 items-center justify-center border-2 font-sans text-base font-bold uppercase transition-colors active:translate-y-0.5 ${
        wide ? "flex-[1.6] text-[11px]" : "flex-1"
      } ${state ? STATE_STYLE[state] : "border-border bg-secondary text-foreground hover:bg-border"}`}
    >
      {label}
    </button>
  );
}
