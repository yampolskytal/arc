import { describe, expect, it } from "vitest";
import { ANSWERS } from "@/games/wordGuess/answers";
import { isValidWord, pointsForWin, scoreGuess } from "@/games/wordGuess/logic";

describe("scoreGuess", () => {
  it("marks every letter correct for the right word", () => {
    expect(scoreGuess("crane", "crane")).toEqual(["correct", "correct", "correct", "correct", "correct"]);
  });

  it("marks a repeated letter only as many times as the word has it", () => {
    // ABIDE has one E: the first E in SPEED is yellow, the second is gray.
    expect(scoreGuess("speed", "abide")).toEqual(["absent", "absent", "present", "absent", "present"]);
  });

  it("gives the right spot priority over the wrong spot", () => {
    expect(scoreGuess("papal", "apple")).toEqual(["present", "present", "correct", "absent", "present"]);
  });
});

describe("pointsForWin", () => {
  it("scores more for fewer tries", () => {
    expect(pointsForWin(1)).toBe(600);
    expect(pointsForWin(6)).toBe(100);
  });
});

describe("word lists", () => {
  it("accepts every secret word as a guess and rejects non-words", () => {
    expect(ANSWERS.length).toBeGreaterThan(400);
    expect(ANSWERS.every((word) => word.length === 5 && isValidWord(word))).toBe(true);
    expect(isValidWord("zzzzz")).toBe(false);
  });
});
