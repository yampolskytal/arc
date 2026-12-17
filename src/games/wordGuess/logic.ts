import { VALID_WORDS } from "./validWords";

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type LetterState = "correct" | "present" | "absent";

/** Colours one guess: right spot, wrong spot, or not in the word. */
export function scoreGuess(guess: string, answer: string): LetterState[] {
  const result: LetterState[] = Array.from({ length: guess.length }, () => "absent");
  const left = new Map<string, number>();

  for (let i = 0; i < guess.length; i += 1) {
    const a = answer.charAt(i);
    if (guess.charAt(i) === a) result[i] = "correct";
    else left.set(a, (left.get(a) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i += 1) {
    if (result[i] === "correct") continue;
    const g = guess.charAt(i);
    const count = left.get(g) ?? 0;
    if (count > 0) {
      result[i] = "present";
      left.set(g, count - 1);
    }
  }
  return result;
}

/** Fewer guesses, more points: 600 for a first-try win down to 100 on the last try. */
export function pointsForWin(guessesUsed: number): number {
  return (MAX_GUESSES + 1 - guessesUsed) * 100;
}

const RANK: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 };

/** Best known colour for each letter, for the on-screen keyboard. */
export function keyboardStates(guesses: readonly string[], answer: string): Record<string, LetterState> {
  const states: Record<string, LetterState> = {};
  for (const guess of guesses) {
    scoreGuess(guess, answer).forEach((state, i) => {
      const letter = guess.charAt(i);
      const known = states[letter];
      if (!known || RANK[state] > RANK[known]) states[letter] = state;
    });
  }
  return states;
}

let validSet: Set<string> | undefined;

export function isValidWord(word: string): boolean {
  if (!validSet) {
    validSet = new Set();
    for (let i = 0; i < VALID_WORDS.length; i += WORD_LENGTH) {
      validSet.add(VALID_WORDS.slice(i, i + WORD_LENGTH));
    }
  }
  return validSet.has(word);
}
