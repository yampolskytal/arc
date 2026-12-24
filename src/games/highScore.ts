import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "pavels-arcade:highscore:";
const PLAYER_KEY = "pavels-arcade:player";
export const NAME_MAX = 10;

export interface HighScore {
  score: number;
  /** Who set it; empty when nobody put a name in. */
  name: string;
}

const NONE: HighScore = { score: 0, name: "" };

export function highScoreKey(gameId: string): string {
  return `${PREFIX}${gameId}`;
}

/** Names are arcade style: capitals, digits and spaces, up to 10 characters. */
export function cleanName(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/^ +/, "")
    .slice(0, NAME_MAX);
}

/** The high score only goes up, and the name goes with whoever beat it. */
export function nextHighScore(current: HighScore, score: number, name: string): HighScore {
  if (!Number.isFinite(score)) return current;
  const whole = Math.floor(score);
  return whole > current.score ? { score: whole, name: cleanName(name).trim() } : current;
}

function parse(raw: string | null): HighScore {
  if (raw === null) return NONE;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "number") return value > 0 ? { score: Math.floor(value), name: "" } : NONE;
    if (typeof value === "object" && value !== null) {
      const record = value as Record<string, unknown>;
      const score = record["score"];
      const name = record["name"];
      if (typeof score === "number" && Number.isFinite(score) && score > 0) {
        return {
          score: Math.floor(score),
          name: typeof name === "string" ? cleanName(name).trim() : "",
        };
      }
    }
  } catch {
    // Unreadable value: treat as no high score.
  }
  return NONE;
}

export function readHighScore(gameId: string): HighScore {
  try {
    return parse(window.localStorage.getItem(highScoreKey(gameId)));
  } catch {
    return NONE;
  }
}

function writeHighScore(gameId: string, value: HighScore): void {
  try {
    window.localStorage.setItem(highScoreKey(gameId), JSON.stringify(value));
  } catch {
    // Storage can be blocked (private mode); the score still shows for this visit.
  }
}

/** High score for one game, loaded from and saved to this device. */
export function useHighScore(gameId: string): {
  high: HighScore;
  /** Reports a score; true when it became the new high score. */
  submit: (score: number, name: string) => boolean;
  /** Changes the name on the current high score. */
  rename: (name: string) => void;
} {
  const [high, setHigh] = useState<HighScore>(NONE);

  const bestRef = useRef(NONE);
  useEffect(() => {
    bestRef.current = readHighScore(gameId);
    setHigh(bestRef.current);
  }, [gameId]);

  const submit = useCallback(
    (score: number, name: string) => {
      const stored = readHighScore(gameId);
      const before = stored.score > bestRef.current.score ? stored : bestRef.current;
      const best = nextHighScore(before, score, name);
      if (best === before) return false;
      writeHighScore(gameId, best);
      bestRef.current = best;
      setHigh(best);
      return true;
    },
    [gameId],
  );

  const rename = useCallback(
    (name: string) => {
      const before = bestRef.current;
      if (before.score <= 0 || readHighScore(gameId).score > before.score) return;
      const renamed = { score: before.score, name: cleanName(name).trim() };
      writeHighScore(gameId, renamed);
      bestRef.current = renamed;
      setHigh(renamed);
    },
    [gameId],
  );

  return { high, submit, rename };
}

/** The player's name, remembered on this device across all games. */
export function usePlayerName(): [string, (name: string) => void] {
  const [name, setName] = useState("");

  useEffect(() => {
    try {
      setName(cleanName(window.localStorage.getItem(PLAYER_KEY) ?? ""));
    } catch {
      // No saved name.
    }
  }, []);

  const update = useCallback((raw: string) => {
    const next = cleanName(raw);
    setName(next);
    try {
      window.localStorage.setItem(PLAYER_KEY, next.trim());
    } catch {
      // Name still works for this visit.
    }
  }, []);

  return [name, update];
}

/** High scores for every game, for the hub grid. Empty until the page has loaded. */
export function useAllHighScores(gameIds: readonly string[]): Record<string, HighScore> {
  const [scores, setScores] = useState<Record<string, HighScore>>({});
  const key = gameIds.join("|");

  useEffect(() => {
    const next: Record<string, HighScore> = {};
    for (const id of key.split("|")) next[id] = readHighScore(id);
    setScores(next);
  }, [key]);

  return scores;
}
