import { describe, expect, it } from "vitest";
import { cleanName, nextHighScore } from "@/games/highScore";

const held = { score: 120, name: "PAVEL" };

describe("nextHighScore", () => {
  it("replaces the high score and puts the new player's name on it", () => {
    expect(nextHighScore(held, 150, "Tal")).toEqual({ score: 150, name: "TAL" });
  });

  it("keeps the old score and name when the new score is lower or equal", () => {
    expect(nextHighScore(held, 90, "Tal")).toEqual(held);
    expect(nextHighScore(held, 120, "Tal")).toEqual(held);
  });

  it("ignores scores that are not real numbers", () => {
    expect(nextHighScore(held, Number.NaN, "Tal")).toEqual(held);
    expect(nextHighScore(held, Number.POSITIVE_INFINITY, "Tal")).toEqual(held);
  });
});

describe("cleanName", () => {
  it("keeps names to 10 capital letters, digits and spaces", () => {
    expect(cleanName("tal <b>yampolsky</b>!")).toBe("TAL BYAMPO");
  });
});
