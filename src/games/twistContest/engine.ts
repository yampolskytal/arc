export type Lane = 0 | 1 | 2 | 3;
export const MAX_LEVEL = 3;
export const NOTE_COUNT = 48;
export const BEAT = 60 / 128;
export const LEAD_IN = 2;
export const LOOP_BEATS = 64;
export const HIT_WINDOW = 0.18;
export const PERFECT_WINDOW = 0.075;
export const SYNC_WINDOW = 0.09;
export const MISS_LIMIT = 7;
export const TROPHY_RATE = 0.75;
const EPS = 1e-8;
export interface Note {
  lane: Lane;
  partner?: Lane;
  time: number;
  difficulty: number;
  travel: number;
}

export type Pose = { step: number; reach: number };
export const REST: Pose = { step: 0, reach: 0 };
export function poseFor(lane: Lane, partner?: Lane): Pose {
  const lanes = [lane, partner];
  return {
    step: lanes.includes(0) ? -1 : lanes.includes(3) ? 1 : 0,
    reach: lanes.includes(1) ? 1 : lanes.includes(2) ? -1 : 0,
  };
}
export interface Motion {
  from: Pose;
  to: Pose;
  time: number;
}
export function poseAt(motion: Motion | null, time: number): Pose {
  if (!motion) return REST;
  const age = Math.max(0, time - motion.time);
  if (age >= 0.38) return REST;
  const entering = age < 0.065;
  const a = entering ? motion.from : motion.to;
  const b = entering ? motion.to : REST;
  const t = entering ? 1 - (1 - age / 0.065) ** 2 : Math.max(0, (age - 0.21) / 0.17) ** 2;
  return { step: a.step + (b.step - a.step) * t, reach: a.reach + (b.reach - a.reach) * t };
}
export interface Dancer {
  motion: Motion | null;
  results: ("pending" | "perfect" | "good" | "miss")[];
  partial: { index: number; lane: Lane; time: number } | null;
  score: number;
  combo: number;
  bestCombo: number;
  hits: number;
  misses: number;
  missStreak: number;
  judgment: string;
}
export interface State {
  phase: "ready" | "playing" | "over";
  level: number;
  time: number;
  duration: number;
  notes: Note[];
  players: [Dancer, Dancer];
  solo: boolean;
  current: number;
}

// Each phrase fills more of the quarter-note grid without changing the song tempo.
// The order distributes the remaining rests across each eight-step phrase.
const REST_ORDER = [1, 4, 2, 6, 0, 5, 3, 7];
const REST_COUNTS = [8, 7, 6, 4, 2, 1, 0, 0];
type Prompt = Lane | [0 | 3, 1 | 2];
const PHRASES: readonly Prompt[][] = [
  [0, 1, 3, 2, 0, 1, 3, 2],
  [0, 3, 0, 1, 3, 0, 3, 2],
  [1, 0, 2, 3, 0, 2, 1, 3],
  [0, 1, 2, 3, 1, 0, [3, 2], 1],
  [3, 2, [0, 1], 3, 0, 1, [0, 2], 3],
  [1, 0, [3, 1], 2, 0, 1, [3, 2], 0],
];

function chart(level: number): Note[] {
  const notes: Note[] = [];
  let beat = 0;
  for (const [sequence, pattern] of PHRASES.entries()) {
    const difficulty = level + sequence;
    for (const [index, prompt] of pattern.entries()) {
      const time = LEAD_IN + beat * BEAT;
      const pair = Array.isArray(prompt);
      const arrows = pair ? { lane: prompt[0], partner: prompt[1] } : { lane: prompt };
      notes.push({ ...arrows, time, difficulty, travel: 1.55 - 0.09 * (difficulty - 1) });
      beat += REST_ORDER[index]! < REST_COUNTS[difficulty - 1]! ? 2 : 1;
    }
  }
  return notes;
}
export function createState(level = 1, solo = false): State {
  const chosen = Math.max(1, Math.min(MAX_LEVEL, Math.trunc(level)));
  const notes = chart(chosen);
  const dancer = (): Dancer => ({
    results: notes.map(() => "pending"),
    motion: null,
    partial: null,
    score: 0,
    combo: 0,
    bestCombo: 0,
    hits: 0,
    misses: 0,
    missStreak: 0,
    judgment: "READY",
  });
  return {
    phase: "ready",
    level: chosen,
    time: 0,
    current: -1,
    duration: notes[notes.length - 1]!.time + 1,
    notes,
    players: [dancer(), dancer()],
    solo,
  };
}
export function start(state: State): void {
  if (state.phase === "ready") state.phase = "playing";
}

function miss(player: Dancer, index: number) {
  player.results[index] = "miss";
  player.partial = null;
  player.misses++;
  player.missStreak++;
  player.combo = 0;
  player.judgment = "MISS";
}
export function advance(state: State, seconds: number): void {
  if (state.phase !== "playing") return;
  const target = Math.min(state.duration, state.time + Math.max(0, seconds));
  const active = state.solo ? [state.players[0]] : state.players;
  // Resolve both players for a step before deciding the winner. A delayed
  // frame must never allow a later step to turn an earlier loss into a tie.
  for (const [index, note] of state.notes.entries()) {
    if (note.time - HIT_WINDOW > target) break;
    let lastDeadline = state.time;
    for (const player of active) {
      if (player.results[index] !== "pending") continue;
      const deadline = Math.min(
        note.time + HIT_WINDOW,
        player.partial?.index === index ? player.partial.time + SYNC_WINDOW : Infinity,
      );
      if (target > deadline + EPS) {
        miss(player, index);
        lastDeadline = Math.max(lastDeadline, deadline);
      }
    }
    if (active.some(eliminated)) {
      state.phase = "over";
      state.time = lastDeadline;
      state.current = index;
      return;
    }
  }
  state.time = target;
  while ((state.notes[state.current + 1]?.time ?? Infinity) <= state.time) state.current++;
  if (state.time >= state.duration) state.phase = "over";
}
export function eliminated(player: Dancer) {
  return player.missStreak >= MISS_LIMIT;
}
export function hit(state: State, playerId: 0 | 1, lane: Lane): void {
  if (state.phase !== "playing" || (state.solo && playerId === 1)) return;
  const player = state.players[playerId];
  const index = state.notes.findIndex(
    (note, i) =>
      player.results[i] === "pending" && Math.abs(state.time - note.time) <= HIT_WINDOW + EPS,
  );
  const note = state.notes[index];
  if (!note || (note.lane !== lane && note.partner !== lane)) {
    if (note) {
      miss(player, index);
      if (eliminated(player)) state.phase = "over";
    } else {
      player.combo = 0;
      player.judgment = "OFF BEAT";
    }
    return;
  }
  let error = Math.abs(state.time - note.time);
  if (note.partner !== undefined) {
    const first = player.partial;
    if (!first) {
      player.partial = { index, lane, time: state.time };
      player.judgment = "PAIR…";
      return;
    }
    if (first.lane === lane) return;
    error = Math.max(error, Math.abs(first.time - note.time));
    player.partial = null;
  }
  const perfect = error <= PERFECT_WINDOW + EPS;
  player.results[index] = perfect ? "perfect" : "good";
  player.missStreak = 0;
  player.hits += 1;
  player.combo += 1;
  player.bestCombo = Math.max(player.bestCombo, player.combo);
  player.score += (perfect ? 100 : 60) + Math.min(player.combo - 1, 10) * 5;
  player.judgment = perfect ? "PERFECT!" : "GOOD!";
  player.motion = {
    time: state.time,
    from: poseAt(player.motion, state.time),
    to: poseFor(note.lane, note.partner),
  };
}
export function trophy(player: Dancer): boolean {
  return player.hits / NOTE_COUNT >= TROPHY_RATE;
}
// Accuracy is the share of judged steps completed successfully. Pending
// notes (including the other player's unfinished pair) are never misses.
export function winner(state: State): 0 | 1 | null {
  const [a, b] = state.players;
  if (state.solo) return null;
  if (eliminated(a) !== eliminated(b)) return eliminated(a) ? 1 : 0;
  if (a.score !== b.score) return a.score > b.score ? 0 : 1;
  if (eliminated(a) && eliminated(b)) {
    const difference = a.hits * (b.hits + b.misses) - b.hits * (a.hits + a.misses);
    if (difference !== 0) return difference > 0 ? 0 : 1;
  }
  return null;
}
export function result(state: State): string {
  if (state.solo) {
    if (eliminated(state.players[0])) return "GAME OVER · 7 MISSES";
    return trophy(state.players[0]) ? "GOLDEN TROPHY!" : "KEEP TWISTING!";
  }
  const id = winner(state);
  return id === null ? "IT’S A TIE!" : `PLAYER ${id + 1} WINS!`;
}
