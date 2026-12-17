import { useCallback, useEffect, useState } from "react";

const PREFIX = "pavels-arcade:highscore:";

export function highScoreKey(gameId: string): string {
  return `${PREFIX}${gameId}`;
}

/** The high score only ever goes up, and only for real, positive scores. */
export function nextHighScore(current: number, score: number): number {
  if (!Number.isFinite(score)) return current;
  const whole = Math.floor(score);
  return whole > current ? whole : current;
}

export function readHighScore(gameId: string): number {
  try {
    const raw = window.localStorage.getItem(highScoreKey(gameId));
    const value = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(gameId: string, value: number): void {
  try {
    window.localStorage.setItem(highScoreKey(gameId), String(value));
  } catch {
    // Storage can be blocked (private mode); the score still shows for this visit.
  }
}

/** High score for one game, loaded from and saved to this device. */
export function useHighScore(gameId: string): [number, (score: number) => void] {
  const [high, setHigh] = useState(0);

  useEffect(() => {
    setHigh(readHighScore(gameId));
  }, [gameId]);

  const submit = useCallback(
    (score: number) => {
      const best = nextHighScore(readHighScore(gameId), score);
      writeHighScore(gameId, best);
      setHigh(best);
    },
    [gameId],
  );

  return [high, submit];
}

/** High scores for every game, for the hub grid. Empty until the page has loaded. */
export function useAllHighScores(gameIds: readonly string[]): Record<string, number> {
  const [scores, setScores] = useState<Record<string, number>>({});
  const key = gameIds.join("|");

  useEffect(() => {
    const next: Record<string, number> = {};
    for (const id of key.split("|")) next[id] = readHighScore(id);
    setScores(next);
  }, [key]);

  return scores;
}
