export type Lane = 0 | 1 | 2 | 3;
export const MAX_LEVEL = 3;
export const NOTE_COUNT = 48;
export const HIT_WINDOW = 0.18;
export const PERFECT_WINDOW = 0.075;
export const TROPHY_RATE = 0.75;
export interface Note { lane: Lane; time: number }
export interface Dancer {
  results: ("pending" | "perfect" | "good" | "miss")[];
  score: number;
  combo: number;
  bestCombo: number;
  hits: number;
  misses: number;
  judgment: string;
}
export interface State {
  phase: "ready" | "playing" | "over";
  level: number;
  time: number;
  beat: number;
  duration: number;
  notes: Note[];
  players: [Dancer, Dancer];
  solo: boolean;
}
const PATTERN: readonly Lane[] = [0, 1, 3, 2, 0, 3, 1, 2, 3, 0, 2, 1, 0, 2, 3, 1];
export function createState(level = 1, solo = false): State {
  const chosen = Math.max(1, Math.min(MAX_LEVEL, level));
  const beat = 60 / (100 + (chosen - 1) * 20);
  const notes = Array.from({ length: NOTE_COUNT }, (_, i) => ({
    lane: PATTERN[(i + (chosen - 1) * 3) % PATTERN.length] ?? 0, time: 2 + i * beat,
  }));
  const dancer = (): Dancer => ({ results: notes.map(() => "pending"), score: 0, combo: 0,
    bestCombo: 0, hits: 0, misses: 0, judgment: "READY" });
  return { phase: "ready", level: chosen, time: 0, beat,
    duration: 2 + NOTE_COUNT * beat + 1, notes, players: [dancer(), dancer()], solo };
}
export function start(state: State): void { if (state.phase === "ready") state.phase = "playing"; }
export function advance(state: State, seconds: number): void {
  if (state.phase !== "playing") return;
  state.time = Math.min(state.duration, state.time + Math.max(0, seconds));
  for (const player of state.solo ? [state.players[0]] : state.players) {
    state.notes.forEach((note, i) => {
      if (player.results[i] === "pending" && state.time > note.time + HIT_WINDOW) {
        player.results[i] = "miss";
        player.misses += 1;
        player.combo = 0;
        player.judgment = "MISS";
      }
    });
  }
  if (state.time >= state.duration) state.phase = "over";
}
export function hit(state: State, playerId: 0 | 1, lane: Lane): void {
  if (state.phase !== "playing" || (state.solo && playerId === 1)) return;
  const player = state.players[playerId];
  let closest = -1;
  let error = HIT_WINDOW + 0.000001;
  state.notes.forEach((note, i) => {
    const distance = Math.abs(note.time - state.time);
    if (note.lane === lane && player.results[i] === "pending" && distance <= error) {
      closest = i;
      error = distance;
    }
  });
  if (closest < 0) {
    player.combo = 0;
    player.judgment = "OFF BEAT";
    return;
  }
  const perfect = error <= PERFECT_WINDOW;
  player.results[closest] = perfect ? "perfect" : "good";
  player.hits += 1;
  player.combo += 1;
  player.bestCombo = Math.max(player.bestCombo, player.combo);
  player.score += (perfect ? 100 : 60) + Math.min(player.combo - 1, 10) * 5;
  player.judgment = perfect ? "PERFECT!" : "GOOD!";
}
export function trophy(player: Dancer): boolean { return player.hits / NOTE_COUNT >= TROPHY_RATE; }
export function result(state: State): string {
  if (state.solo) return trophy(state.players[0]) ? "GOLDEN TROPHY!" : "KEEP TWISTING!";
  const [a, b] = state.players;
  if (a.score === b.score) return "IT’S A TIE!";
  return a.score > b.score ? "PLAYER 1 WINS!" : "PLAYER 2 WINS!";
}