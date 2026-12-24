import { describe, expect, it } from "vitest";
import {
  BEAT,
  HIT_WINDOW,
  winner,
  SYNC_WINDOW,
  REST,
  poseAt,
  poseFor,
  NOTE_COUNT,
  advance,
  createState,
  hit,
  result,
  start,
  trophy,
} from "@/games/twistContest/engine";

describe("Twist Contest", () => {
  it("provides 48 prompts at three selectable densities", () => {
    const slow = createState(1);
    const fast = createState(3);
    expect(slow.notes).toHaveLength(48);
    expect(slow.notes[1]!.time - slow.notes[0]!.time).toBeCloseTo(2 * BEAT);
    expect(fast.duration).toBeLessThan(slow.duration);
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
    const state = createState();
    start(state);
    advance(state, 2);
    hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].score).toBe(100);
    hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].hits).toBe(1);
    advance(state, state.notes[1]!.time - state.time);
    hit(state, 0, state.notes[1]?.lane ?? 0);
    expect(state.players[0].score).toBe(200);
  });
  it("gives 60 for a good hit and tracks each player independently", () => {
    const state = createState();
    start(state);
    advance(state, 2.12);
    hit(state, 0, state.notes[0]?.lane ?? 0);
    expect(state.players[0].score).toBe(60);
    expect(state.players[1].score).toBe(0);
  });
  it("adds a combo bonus for consecutive hits", () => {
    const state = createState();
    start(state);
    advance(state, 2);
    hit(state, 0, 0);
    advance(state, state.notes[1]!.time - state.time);
    hit(state, 0, 1);
    expect(state.players[0].combo).toBe(2);
    expect(state.players[0].score).toBe(205);
  });
  it("misses late notes and breaks the combo on a wrong arrow", () => {
    const state = createState();
    start(state);
    advance(state, 2);
    hit(state, 0, 0);
    hit(state, 0, 3);
    expect(state.players[0].combo).toBe(0);
    advance(state, state.notes[1]!.time + HIT_WINDOW + 0.01 - state.time);
    expect(state.players[0].misses).toBe(1);
    expect(state.players[1].misses).toBe(2);
  });
  it("awards the Golden Trophy at 75 percent of the notes", () => {
    const state = createState(1, true);
    start(state);
    for (let i = 0; i < NOTE_COUNT; i += 1) {
      const note = state.notes[i];
      if (!note) continue;
      advance(state, note.time - state.time);
      if (i % 4 !== 0) {
        hit(state, 0, note.lane);
        if (note.partner !== undefined) hit(state, 0, note.partner);
      }
    }
    advance(state, state.duration);
    expect(state.phase).toBe("over");
    expect(trophy(state.players[0])).toBe(true);
    expect(result(state)).toBe("GOLDEN TROPHY!");
    state.players[0].hits = 35;
    expect(trophy(state.players[0])).toBe(false);
  });
  it("allows both players to hit the same note and announces the winner", () => {
    const state = createState();
    start(state);
    advance(state, 2);
    hit(state, 0, 0);
    hit(state, 1, 0);
    expect(result(state)).toBe("IT’S A TIE!");
    advance(state, state.notes[1]!.time - state.time);
    hit(state, 1, 1);
    expect(result(state)).toBe("PLAYER 2 WINS!");
  });
  it("stops a delayed frame at the seventh missed step and ignores further input", () => {
    const state = createState();
    start(state);
    advance(state, state.duration);
    expect(state.players[0].misses).toBe(7);
    expect(state.current).toBe(6);
    hit(state, 0, 0);
    expect(state.players[0].score).toBe(0);
  });
});
describe("Diner Twist choreography", () => {
  it("maps steps, raised hands and bends independently and settles after a hit", () => {
    expect(poseFor(0)).toEqual({ step: -1, reach: 0 });
    expect(poseFor(3)).toEqual({ step: 1, reach: 0 });
    expect(poseFor(1)).toEqual({ step: 0, reach: 1 });
    expect(poseFor(2)).toEqual({ step: 0, reach: -1 });
    expect(poseFor(3, 2)).toEqual({ step: 1, reach: -1 });
    const s = createState();
    start(s);
    advance(s, 2);
    hit(s, 0, 0);
    expect(poseAt(s.players[0].motion, s.time + 0.03).step).toBeLessThan(0);
    expect(poseAt(s.players[0].motion, s.time + 0.13)).toEqual(poseFor(0));
    expect(poseAt(s.players[0].motion, s.time + 0.4)).toEqual(REST);
  });
  it.each([0, 1] as const)("keeps P%i input local to its own score and pose", (id) => {
    const s = createState();
    start(s);
    advance(s, 2);
    const other = s.players[id === 0 ? 1 : 0];
    const before = structuredClone(other);
    hit(s, id, 0);
    advance(s, 0.08);
    expect(s.players[id].score).toBe(100);
    expect(poseAt(s.players[id].motion, s.time)).toEqual(poseFor(0));
    expect(other).toEqual(before);
    expect(poseAt(other.motion, s.time)).toEqual(REST);
  });
  it("does not retime the first dancer when the other hits later", () => {
    const s = createState();
    start(s);
    advance(s, 2);
    hit(s, 0, 0);
    const first = s.players[0].motion;
    advance(s, 0.11);
    hit(s, 1, 0);
    expect(s.players[0].motion).toBe(first);
    expect(s.players[1].motion?.time).toBeCloseTo(2.11);
    expect(s.players.map((p) => p.score)).toEqual([100, 60]);
  });
  it("leaves the second dancer idle for the full solo contest", () => {
    const s = createState(1, true);
    const before = structuredClone(s.players[1]);
    start(s);
    advance(s, 2);
    hit(s, 1, 0);
    hit(s, 0, 0);
    expect(s.players[0].motion?.to).toEqual(poseFor(0));
    advance(s, s.duration);
    expect(s.players[1]).toEqual(before);
  });
  it("requires both halves inside the hit window even when synchronized", () => {
    const { s, note } = pair();
    advance(s, HIT_WINDOW - 0.01);
    hit(s, 0, note.lane);
    advance(s, 0.02);
    hit(s, 0, note.partner!);
    expect(s.players[0].hits).toBe(0);
    expect(s.players[0].motion).toBeNull();
  });
  it("rejects wrong lanes and never dances for missed prompts", () => {
    const s = createState();
    start(s);
    advance(s, 2);
    hit(s, 0, 3);
    hit(s, 0, 0);
    expect(s.players[0].misses).toBe(1);
    expect(s.players[0].score).toBe(0);
    expect(s.players[0].motion).toBeNull();
  });
  it.each([1, 2, 3])("has a deterministic, accelerating, playable chart at level %i", (level) => {
    const s = createState(level, true);
    start(s);
    expect(s.notes).toEqual(createState(level).notes);
    expect(s.notes.slice(0, 24).every((n) => n.partner === undefined)).toBe(true);
    expect(s.notes.at(-1)!.travel).toBeLessThan(s.notes[0]!.travel);
    expect(s.notes.at(-1)!.difficulty).toBe(level + 5);
    expect(s.notes[41]!.time - s.notes[40]!.time).toBeLessThan(s.notes[1]!.time - 2);
    for (const n of s.notes) {
      expect(n.time - s.time).toBeGreaterThan(2 * HIT_WINDOW);
      advance(s, n.time - s.time);
      hit(s, 0, n.lane);
      if (n.partner !== undefined) {
        expect([0, 3]).toContain(n.lane);
        expect([1, 2]).toContain(n.partner);
        hit(s, 0, n.partner);
      }
    }
    expect(s.players[0].hits).toBe(NOTE_COUNT);
    expect(s.players[0].bestCombo).toBe(NOTE_COUNT);
  });

  function pair() {
    const s = createState();
    start(s);
    const note = s.notes.find((n) => n.partner !== undefined)!;
    // Isolate one late-chart pair without timing out during the preceding singles.
    s.notes = [note];
    advance(s, note.time - s.time);
    return { s, note };
  }
  it("requires distinct lanes, accepts reverse order and judges the worse timing once", () => {
    const { s, note } = pair();
    hit(s, 0, note.partner!);
    hit(s, 0, note.partner!);
    expect(s.players[0].motion).toBeNull();
    expect(s.players[0].score).toBe(0);
    advance(s, SYNC_WINDOW);
    hit(s, 0, note.lane);
    expect(s.players[0].score).toBe(60);
    expect(s.players[0].motion?.to).toEqual(poseFor(note.lane, note.partner));
    hit(s, 0, note.lane);
    expect(s.players[0].hits).toBe(1);
  });
  it("keeps halves independent across players and expires each incomplete pair once", () => {
    const { s, note } = pair();
    hit(s, 0, note.lane);
    hit(s, 1, note.partner!);
    const misses = s.players[0].misses;
    advance(s, SYNC_WINDOW + 0.001);
    hit(s, 0, note.partner!);
    advance(s, 0.15);
    for (const p of s.players) {
      expect(p.score).toBe(0);
      expect(p.misses).toBe(misses + 1);
      expect(p.partial).toBeNull();
    }
    expect(s.players[0].motion).toBeNull();
  });
  it("accepts independent perfect pairs from both players", () => {
    const { s, note } = pair();
    hit(s, 0, note.lane);
    hit(s, 1, note.partner!);
    advance(s, 0.04);
    hit(s, 1, note.lane);
    hit(s, 0, note.partner!);
    expect(s.players.map((p) => p.score)).toEqual([100, 100]);
  });
});

describe("seven-miss elimination", () => {
  it("counts a scheduled step once despite wrong keys and resets only on success", () => {
    const s = createState();
    start(s);
    advance(s, 2);
    for (const lane of [3, 2, 3, 0] as const) hit(s, 0, lane);
    expect(s.players[0].missStreak).toBe(1);
    advance(s, s.notes[6]!.time - s.time);
    expect(s.players.map((p) => p.missStreak)).toEqual([6, 6]);
    hit(s, 1, s.notes[6]!.lane);
    expect(s.players.map((p) => p.missStreak)).toEqual([6, 0]);
    hit(s, 0, 0);
    expect(s.phase).toBe("over");
    expect(winner(s)).toBe(1);
    const frozen = structuredClone(s);
    advance(s, 200);
    hit(s, 0, 3);
    hit(s, 1, 1);
    start(s);
    expect(s).toEqual(frozen);
  });
  it("immediately eliminates a solo player and never judges the inactive player", () => {
    const s = createState(2, true);
    start(s);
    advance(s, s.notes[6]!.time + HIT_WINDOW + 0.001);
    expect(s.phase).toBe("over");
    expect(s.players.map((p) => p.misses)).toEqual([7, 0]);
    expect(s.players[1].results.every((r) => r === "pending")).toBe(true);
    expect(result(s)).toContain("GAME OVER");
  });
  it("stops at the first elimination even after a long frame", () => {
    const s = createState();
    start(s);
    advance(s, 2);
    hit(s, 0, 0);
    advance(s, 100);
    expect(s.players.map((p) => p.missStreak)).toEqual([6, 7]);
    expect(winner(s)).toBe(0);
    expect(s.players[0].results[7]).toBe("pending");
  });
  it("one interrupted pair is a single miss and a complete pair clears the streak", () => {
    const s = createState();
    start(s);
    const pair = s.notes.find((n) => n.partner !== undefined)!;
    s.notes = [...s.notes.slice(0, 6), pair];
    advance(s, pair.time);
    hit(s, 0, pair.lane);
    hit(s, 0, pair.lane);
    hit(s, 1, pair.partner!);
    expect(s.players.map((p) => p.missStreak)).toEqual([6, 6]);
    hit(s, 1, pair.lane);
    advance(s, SYNC_WINDOW + 0.001);
    expect(s.players.map((p) => p.missStreak)).toEqual([7, 0]);
    expect(s.players[1].hits).toBe(1);
    expect(winner(s)).toBe(1);
  });
  it("awards the survivor the match even against a higher score", () => {
    const s = createState();
    start(s);
    for (let i = 0; i < 4; i++) {
      const n = s.notes[i]!;
      advance(s, n.time - s.time);
      hit(s, 0, n.lane);
    }
    advance(s, s.notes[5]!.time - s.time);
    hit(s, 1, s.notes[5]!.lane);
    advance(s, 100);
    expect(s.players[0].score).toBeGreaterThan(s.players[1].score);
    expect(winner(s)).toBe(1);
  });
  it("breaks simultaneous elimination by score before accuracy", () => {
    const s = createState();
    start(s);
    advance(s, 2);
    hit(s, 1, 0);
    advance(s, 0.1);
    hit(s, 0, 0);
    advance(s, 100);
    expect(s.players.map((p) => p.missStreak)).toEqual([7, 7]);
    expect(winner(s)).toBe(1);
  });
  it("uses completed-step accuracy when simultaneous eliminations have equal scores", () => {
    const s = createState();
    start(s);
    for (let i = 0; i <= 8; i += 2) {
      const n = s.notes[i]!;
      advance(s, n.time - s.time);
      if (i % 4 === 0) hit(s, 0, n.lane);
      advance(s, 0.1);
      hit(s, 1, n.lane);
    }
    advance(s, 100);
    expect(s.players.map((p) => p.score)).toEqual([300, 300]);
    expect(s.players.map((p) => p.hits)).toEqual([3, 5]);
    expect(winner(s)).toBe(1);
  });
  it("draws on simultaneous elimination with equal scores and accuracy", () => {
    const s = createState();
    start(s);
    advance(s, 100);
    expect(s.players.map((p) => p.misses)).toEqual([7, 7]);
    expect(winner(s)).toBeNull();
    expect(result(s)).toBe("IT’S A TIE!");
  });
});
