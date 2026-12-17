/** Playfield in game pixels: portrait, one player at each end. */
export const W = 180;
export const H = 270;
export const PADDLE_W = 36;
export const PADDLE_H = 4;
export const BALL = 4;
/** Player 2 defends the top, player 1 the bottom. */
export const TOP_Y = 20;
export const BOTTOM_Y = H - 24;
export const WIN_POINTS = 7;

export const START_SPEED = 120;
export const MAX_SPEED = 260;
const SPEED_UP = 1.05;
const MAX_ANGLE = (55 * Math.PI) / 180;
const CPU_SPEED = 85;

export type Player = 1 | 2;

export interface State {
  phase: "serve" | "playing" | "over";
  ball: { x: number; y: number; vx: number; vy: number };
  speed: number;
  /** Paddle centres. */
  p1x: number;
  p2x: number;
  /** [player 1, player 2] */
  points: [number, number];
  /** Paddle hits since the serve, and the longest of the match. */
  rally: number;
  bestRally: number;
  serveTimer: number;
  serveTo: Player;
  winner: Player | null;
}

export function clampPaddle(x: number): number {
  return Math.max(PADDLE_W / 2, Math.min(W - PADDLE_W / 2, x));
}

function centreBall(state: State): void {
  state.ball = { x: (W - BALL) / 2, y: (H - BALL) / 2, vx: 0, vy: 0 };
}

export function createState(): State {
  const state: State = {
    phase: "serve",
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    speed: START_SPEED,
    p1x: W / 2,
    p2x: W / 2,
    points: [0, 0],
    rally: 0,
    bestRally: 0,
    serveTimer: 0.8,
    serveTo: 1,
    winner: null,
  };
  centreBall(state);
  return state;
}

function serve(state: State): void {
  const side = (state.points[0] + state.points[1]) % 2 === 0 ? 1 : -1;
  state.speed = START_SPEED;
  state.ball.vx = side * START_SPEED * 0.35;
  state.ball.vy = (state.serveTo === 1 ? 1 : -1) * START_SPEED * 0.94;
  state.phase = "playing";
}

/** A missed ball is a point for the other player; first to 7 wins. */
function award(state: State, scorer: Player): void {
  const i = scorer === 1 ? 0 : 1;
  state.points[i] += 1;
  state.rally = 0;
  centreBall(state);
  if (state.points[i] >= WIN_POINTS) {
    state.phase = "over";
    state.winner = scorer;
    return;
  }
  state.phase = "serve";
  state.serveTimer = 1;
  state.serveTo = scorer === 1 ? 2 : 1;
}

function bounce(state: State, player: Player): void {
  const { ball } = state;
  const paddle = player === 1 ? state.p1x : state.p2x;
  const reach = PADDLE_W / 2 + BALL / 2;
  const offset = Math.max(-1, Math.min(1, (ball.x + BALL / 2 - paddle) / reach));
  state.speed = Math.min(MAX_SPEED, state.speed * SPEED_UP);
  // Hitting with the edge of the paddle sends the ball off at a sharper angle.
  const angle = offset * MAX_ANGLE;
  ball.vx = state.speed * Math.sin(angle);
  ball.vy = (player === 1 ? -1 : 1) * state.speed * Math.cos(angle);
  ball.y = player === 1 ? BOTTOM_Y - BALL : TOP_Y + PADDLE_H;
  state.rally += 1;
  state.bestRally = Math.max(state.bestRally, state.rally);
}

function tick(state: State, dt: number): void {
  if (state.phase === "serve") {
    state.serveTimer -= dt;
    if (state.serveTimer <= 0) serve(state);
    return;
  }
  const { ball } = state;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x < 0) {
    ball.x = 0;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > W - BALL) {
    ball.x = W - BALL;
    ball.vx = -Math.abs(ball.vx);
  }

  const cx = ball.x + BALL / 2;
  const reach = PADDLE_W / 2 + BALL / 2;
  if (ball.vy > 0) {
    const edge = ball.y + BALL;
    if (edge >= BOTTOM_Y && edge <= BOTTOM_Y + PADDLE_H + 3 && Math.abs(cx - state.p1x) <= reach) {
      bounce(state, 1);
    } else if (ball.y > H) {
      award(state, 2);
    }
  } else if (ball.vy < 0) {
    const edge = ball.y;
    if (edge <= TOP_Y + PADDLE_H && edge >= TOP_Y - 3 && Math.abs(cx - state.p2x) <= reach) {
      bounce(state, 2);
    } else if (ball.y + BALL < 0) {
      award(state, 1);
    }
  }
}

/** Advances the match by `dt` seconds. Paddles are moved by the caller. */
export function step(state: State, dt: number): void {
  const parts = Math.max(1, Math.ceil(dt * 120));
  for (let i = 0; i < parts && state.phase !== "over"; i += 1) tick(state, dt / parts);
}

/** Computer opponent for player 2: chases the ball, but only so fast. */
export function moveCpu(state: State, dt: number): void {
  const target = state.ball.vy < 0 ? state.ball.x + BALL / 2 : W / 2;
  const gap = target - state.p2x;
  const most = CPU_SPEED * dt;
  state.p2x = clampPaddle(state.p2x + Math.max(-most, Math.min(most, gap)));
}
