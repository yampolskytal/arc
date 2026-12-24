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
export const MAX_SPEED = 310;
// Road pixels per second gained each second. Default to top speed in ~67 s.
const ACCELERATION = 3;
/** Traffic drives slower than you, so it comes at you at this share of your speed. */
const CLOSING = 0.6;
const SLIDE = 260;

export interface Traffic {
  id: number;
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
  nextId: number;
  spotted: Set<number>;
  bonus: number;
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
    nextId: 1,
    spotted: new Set(),
    bonus: 0,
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

// One random draw per car keeps the seeded road layout unchanged.
export function trafficPaint(random: number) {
  return random < 0.1 ? 0 : random < 0.4 ? 1 : random < 0.7 ? 2 : 3;
}

export function spotYellow(road: Road) {
  if (road.crashed) return 0;
  const yellow = road.traffic.find((car) => {
    const top = Math.round(car.y);
    return car.paint === 0 && top < H && top + CAR_H > 0 && !road.spotted.has(car.id);
  });
  if (yellow) road.spotted.add(yellow.id);
  const points = yellow ? 100 : -50;
  road.bonus += points;
  return points;
}

export function total(road: Road) {
  return metres(road) + road.bonus;
}

function spawnRow(road: Road): void {
  const { rng } = road;
  // One or two lanes are blocked, never all three.
  const open = Math.floor(rng() * LANES);
  const blockBoth = rng() < 0.4;
  const skip = blockBoth ? -1 : (open + 1 + Math.floor(rng() * 2)) % LANES;
  for (let lane = 0; lane < LANES; lane += 1) {
    if (lane === open || lane === skip) continue;
    road.traffic.push({ id: road.nextId++, lane, y: -CAR_H, paint: trafficPaint(rng()) });
  }
  const closing = road.speed * CLOSING;
  road.nextIn = Math.max(84, closing * 0.8) + rng() * 40;
}

/** Advances one road by `dt` seconds. */
export function stepRoad(road: Road, dt: number): void {
  if (road.crashed || dt <= 0) return;
  const target = laneX(road.lane);
  const slide = SLIDE * dt;
  road.carX += Math.max(-slide, Math.min(slide, target - road.carX));

  // Integrate the ramp and any time spent cruising at the cap separately.
  const ramp = Math.min(dt, (MAX_SPEED - road.speed) / ACCELERATION);
  const next = Math.min(MAX_SPEED, road.speed + ACCELERATION * ramp);
  const travel = ((road.speed + next) / 2) * ramp + MAX_SPEED * (dt - ramp);
  road.speed = next;
  road.distance += travel;

  const moved = travel * CLOSING;
  for (const car of road.traffic) car.y += moved;
  road.traffic = road.traffic.filter((car) => {
    if (car.y < H + 4) return true;
    road.spotted.delete(car.id);
    return false;
  });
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

/** Distance still determines when the race finishes. Bonuses decide the final standings. */
export function outcome(a: Road, b: Road): Outcome {
  if (!a.crashed && !b.crashed) return null;
  if (!a.crashed && metres(a) <= metres(b)) return null;
  if (!b.crashed && metres(b) <= metres(a)) return null;
  const lead = total(a) - total(b);
  return lead === 0 ? "draw" : lead > 0 ? 0 : 1;
}
