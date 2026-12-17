import { describe, expect, it } from "vitest";
import { nextHighScore } from "@/games/highScore";

describe("nextHighScore", () => {
  it("replaces the high score when the new score beats it", () => {
    expect(nextHighScore(120, 150)).toBe(150);
  });

  it("keeps the high score when the new score is lower or equal", () => {
    expect(nextHighScore(120, 90)).toBe(120);
    expect(nextHighScore(120, 120)).toBe(120);
  });

  it("ignores scores that are not real numbers", () => {
    expect(nextHighScore(120, Number.NaN)).toBe(120);
    expect(nextHighScore(120, Number.POSITIVE_INFINITY)).toBe(120);
  });
});
