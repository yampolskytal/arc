import { describe, expect, it } from "vitest";
import { NOTE_COUNT, advance, createState, hit, result, start, trophy } from "@/games/twistContest/engine";

describe("Twist Contest", () => {
  it("provides 48 beats at three selectable tempos", () => {
    const slow = createState(1);
    const fast = createState(3);
    expect(slow.notes).toHaveLength(48);
    expect(slow.beat).toBe(0.6);
    expect(fast.beat).toBeLessThan(slow.beat);
    expect(createState(99).level).toBe(3);
  });
  it("waits for the player to start", () => {
    const state = createState();
    advance(state, 5);
    hit(state, 0, 0);
    expect(state.time).toBe(0);
    expect(state.players[0].score).toBe(0);
  });
  it("scores perfect hits once, with a combo bonus", () => {
    const state = createState(); start(state);
    advance(state, 2); hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].score).toBe(100);
    hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].hits).toBe(1);
    advance(state, 0.6); hit(state, 0, state.notes[1]?.lane ?? 0);
    expect(state.players[0].score).toBe(200);
  });
  it("gives 60 for a good hit and tracks each player independently", () => {
    const state = createState(); start(state);
    advance(state, 2.12); hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].score).toBe(60);
    expect(state.players[1].score).toBe(0);
  });
  it("adds a combo bonus for consecutive hits", () => {
    const state = createState(); start(state);
    advance(state, 2); hit(state, 0, 0);
    advance(state, 0.6); hit(state, 0, 1);
    expect(state.players[0].combo).toBe(2);
    expect(state.players[0].score).toBe(205);
  });
  it("misses late notes and breaks the combo on a wrong arrow", () => {
    const state = createState(); start(state);
    advance(state, 2); hit(state, 0, 0);
    hit(state, 0, 3);
    expect(state.players[0].combo).toBe(0);
    advance(state, 1);
    expect(state.players[0].misses).toBe(1);
    expect(state.players[1].misses).toBe(2);
  });
  it("awards the Golden Trophy at 75 percent of the notes", () => {
    const state = createState(1, true); start(state);
    for (let i = 0; i < NOTE_COUNT; i += 1) {
      const note = state.notes[i]; if (!note) continue;
      advance(state, note.time - state.time);
      if (i < 36) hit(state, 0, note.lane);
    }
    advance(state, state.duration);
    expect(state.phase).toBe("over");
    expect(trophy(state.players[0])).toBe(true);
    expect(result(state)).toBe("GOLDEN TROPHY!");
    state.players[0].hits = 35;
    expect(trophy(state.players[0])).toBe(false);
  });
  it("allows both players to hit the same note and announces the winner", () => {
    const state = createState(); start(state);
    advance(state, 2); hit(state, 0, 0); hit(state, 1, 0);
    expect(result(state)).toBe("IT’S A TIE!");
    advance(state, 0.6); hit(state, 1, 1);
    expect(result(state)).toBe("PLAYER 2 WINS!");
  });
  it("ends after the chart and ignores further input", () => {
    const state = createState(); start(state);
    advance(state, state.duration);
    expect(state.players[0].misses).toBe(48);
    hit(state, 0, 0);
    expect(state.players[0].score).toBe(0);
  });
});