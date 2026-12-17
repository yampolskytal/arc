/** One road in game pixels. The car drives "up" the screen; traffic slides down. */
export const LANES = 3;
export const LANE_W = 32;
export const SHOULDER = 8;
export const W = LANES * LANE_W + SHOULDER * 2;
export const H = 160;
export const CAR_W = 14;
export const CAR_H = 22;
export const CAR_Y = H - 36;
/** Road pixels per metre of score. */
export const PIXELS_PER_METRE = 10;
export const MAX_START_SPEED = 5;

const BASE_SPEED = 110;
const SPEED_STEP = 35;
const MAX_SPEED = 310;
/** Traffic drives slower than you, so it comes at you at this share of your speed. */
const CLOSING = 0.6;
const SLIDE = 260;

export interface Traffic {
  lane: number;
  /** Top edge. */
  y: number;
  /** Paint colour index. */
  paint: number;
}

export interface Road {
  lane: number;
  /** Centre of the car; slides towards its lane. */
  carX: number;
  speed: number;
  /** Road pixels driven. */
  distance: number;
  crashed: boolean;
  traffic: Traffic[];
  /** Road pixels until the next row of traffic appears. */
  nextIn: number;
  rng: () => number;
}

export function laneX(lane: number): number {
  return SHOULDER + lane * LANE_W + LANE_W / 2;
}

/** A repeatable random stream, so both players can get exactly the same traffic. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function startSpeed(level: number): number {
  return BASE_SPEED + (Math.max(1, Math.min(MAX_START_SPEED, level)) - 1) * SPEED_STEP;
}

/** `level` 1-5 picks how fast the race starts. */
export function createRoad(seed: number, level = 1): Road {
  return {
    lane: 1,
    carX: laneX(1),
    speed: startSpeed(level),
    distance: 0,
    crashed: false,
    traffic: [],
    nextIn: 120,
    rng: seededRandom(seed),
  };
}

export function metres(road: Road): number {
  return Math.floor(road.distance / PIXELS_PER_METRE);
}

/** Moves one lane left (-1) or right (1). */
export function steer(road: Road, dir: number): void {
  if (road.crashed) return;
  road.lane = Math.max(0, Math.min(LANES - 1, road.lane + (dir < 0 ? -1 : 1)));
}

function spawnRow(road: Road): void {
  const { rng } = road;
  // One or two lanes are blocked, never all three.
  const open = Math.floor(rng() * LANES);
  const blockBoth = rng() < 0.4;
  const skip = blockBoth ? -1 : (open + 1 + Math.floor(rng() * 2)) % LANES;
  for (let lane = 0; lane < LANES; lane += 1) {
    if (lane === open || lane === skip) continue;
    road.traffic.push({ lane, y: -CAR_H, paint: Math.floor(rng() * 4) });
  }
  const closing = road.speed * CLOSING;
  road.nextIn = Math.max(84, closing * 0.8) + rng() * 40;
}

/** Advances one road by `dt` seconds. */
export function stepRoad(road: Road, dt: number, level = 1): void {
  if (road.crashed) return;
  const target = laneX(road.lane);
  const slide = SLIDE * dt;
  road.carX += Math.max(-slide, Math.min(slide, target - road.carX));

  road.distance += road.speed * dt;
  road.speed = Math.min(MAX_SPEED, startSpeed(level) + road.distance * 0.012);

  const moved = road.speed * CLOSING * dt;
  for (const car of road.traffic) car.y += moved;
  road.traffic = road.traffic.filter((car) => car.y < H + 4);
  road.nextIn -= moved;
  if (road.nextIn <= 0) spawnRow(road);

  for (const car of road.traffic) {
    const overlapX = Math.abs(laneX(car.lane) - road.carX) < CAR_W - 2;
    const overlapY = car.y + CAR_H > CAR_Y + 2 && car.y < CAR_Y + CAR_H - 2;
    if (overlapX && overlapY) {
      road.crashed = true;
      return;
    }
  }
}

export type Outcome = 0 | 1 | "draw" | null;

/**
 * Two-player result: whoever drives further wins. Once one car has crashed,
 * the other wins the moment it passes that distance.
 */
export function outcome(a: Road, b: Road): Outcome {
  if (a.crashed && b.crashed) {
    if (metres(a) === metres(b)) return "draw";
    return metres(a) > metres(b) ? 0 : 1;
  }
  if (b.crashed && metres(a) > metres(b)) return 0;
  if (a.crashed && metres(b) > metres(a)) return 1;
  return null;
}
