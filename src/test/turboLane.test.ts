import { describe, expect, it } from "vitest";
import {
  CAR_H,
  CAR_Y,
  H,
  LANES,
  MAX_SPEED,
  createRoad,
  laneX,
  metres,
  outcome,
  steer,
  spotYellow,
  stepRoad,
  type Road,
} from "@/games/turboLane/engine";

const DT = 1 / 60;

function drive(road: Road, seconds: number) {
  for (let t = 0; t < seconds; t += DT) stepRoad(road, DT);
}

/** Heads for the open lane of the next row, without swerving into a car alongside. */
function careful(road: Road) {
  if (road.carX !== laneX(road.lane)) return;
  const beside = new Set(
    road.traffic
      .filter((car) => car.y + CAR_H > CAR_Y - 4 && car.y < CAR_Y + CAR_H + 4)
      .map((car) => car.lane),
  );
  const ahead = road.traffic.filter((car) => car.y + CAR_H <= CAR_Y - 4);
  const nearest = Math.max(...ahead.map((car) => car.y));
  const blocked = new Set(ahead.filter((car) => car.y > nearest - 4).map((car) => car.lane));
  if (!blocked.has(road.lane)) return;
  const free = [0, 1, 2]
    .filter((lane) => !blocked.has(lane))
    .sort((x, y) => Math.abs(x - road.lane) - Math.abs(y - road.lane))[0];
  if (free === undefined) return;
  const dir = free > road.lane ? 1 : -1;
  if (!beside.has(road.lane + dir)) steer(road, dir);
}

describe("Turbo Lane rules", () => {
  it("stays inside the three lanes when steering", () => {
    const road = createRoad(1);
    for (let i = 0; i < 5; i += 1) steer(road, -1);
    expect(road.lane).toBe(0);
    for (let i = 0; i < 5; i += 1) steer(road, 1);
    expect(road.lane).toBe(LANES - 1);
    road.nextIn = Infinity;
    drive(road, 1);
    expect(road.carX).toBe(laneX(LANES - 1));
  });

  it("scores one metre per 10 pixels of road and speeds up", () => {
    const road = createRoad(1);
    road.nextIn = Infinity;
    const slow = road.speed;
    drive(road, 5);
    expect(metres(road)).toBe(Math.floor(road.distance / 10));
    expect(metres(road)).toBeGreaterThan(50);
    expect(road.speed).toBeGreaterThan(slow);
  });

  it("accelerates without input at the same rate across frame rates and caps smoothly", () => {
    for (const fps of [15, 30, 60, 144]) {
      const road = createRoad(42);
      road.nextIn = Infinity;
      for (let i = 0; i < fps * 20; i++) stepRoad(road, 1 / fps);
      expect(road.speed).toBeCloseTo(170);
      expect(road.distance).toBeCloseTo(2800);
      for (let i = 0; i < fps * 60; i++) stepRoad(road, 1 / fps);
      expect(road.speed).toBeCloseTo(MAX_SPEED);
      expect(road.distance).toBeCloseTo(80 * MAX_SPEED - (200 * 200) / 6);
      steer(road, -1);
      stepRoad(road, 0.13);
      expect(road.carX).toBe(laneX(0));
      expect(road.speed).toBe(MAX_SPEED);
    }
  });

  it("crashes into traffic in its lane and stops scoring", () => {
    const road = createRoad(1);
    road.nextIn = Infinity;
    road.traffic.push({ id: 1, lane: 1, y: CAR_Y - 60, paint: 0 });
    drive(road, 3);
    expect(road.crashed).toBe(true);
    const at = road.distance;
    const speed = road.speed;
    drive(road, 1);
    expect(road.distance).toBe(at);
    expect(road.speed).toBe(speed);
  });

  it("passes traffic in another lane", () => {
    const road = createRoad(1);
    road.nextIn = Infinity;
    road.traffic.push(
      { id: 1, lane: 0, y: CAR_Y - 60, paint: 0 },
      { id: 2, lane: 2, y: CAR_Y - 60, paint: 0 },
    );
    drive(road, 4);
    expect(road.crashed).toBe(false);
    expect(road.traffic).toHaveLength(0);
  });

  it("never blocks all three lanes at once", () => {
    const road = createRoad(42);
    for (let i = 0; i < 60 * 60; i += 1) {
      road.crashed = false;
      stepRoad(road, DT);
      const rows = new Map<number, number>();
      for (const car of road.traffic)
        rows.set(Math.round(car.y), (rows.get(Math.round(car.y)) ?? 0) + 1);
      for (const count of rows.values()) expect(count).toBeLessThan(LANES);
      for (const car of road.traffic) expect(car.y).toBeLessThan(H + 4);
    }
  });

  it("gives both players the same traffic", () => {
    const a = createRoad(7);
    const b = createRoad(7);
    for (let i = 0; i < 600; i += 1) {
      a.crashed = false;
      b.crashed = false;
      stepRoad(a, DT);
      stepRoad(b, DT);
    }
    expect(a.traffic.map((car) => car.lane)).toEqual(b.traffic.map((car) => car.lane));
  });

  it.each([1, 2, 3, 4, 5])(
    "can always be survived by a careful driver (start speed %i)",
    (level) => {
      const road = createRoad(level * 101, level);
      for (let i = 0; i < 60 * 120 && !road.crashed; i += 1) {
        careful(road);
        stepRoad(road, DT);
      }
      expect(road.crashed).toBe(false);
    },
  );

  it("starts faster on a higher start speed", () => {
    expect(createRoad(1, 4).speed).toBeGreaterThan(createRoad(1, 1).speed);
  });
});

describe("Turbo Lane two-player result", () => {
  const at = (distance: number, crashed: boolean): Road => ({
    ...createRoad(1),
    distance,
    crashed,
  });

  it("has no winner while both are driving", () => {
    expect(outcome(at(500, false), at(900, false))).toBeNull();
  });

  it("keeps the race going while the survivor is still behind", () => {
    expect(outcome(at(500, false), at(900, true))).toBeNull();
  });

  it("gives the win to the survivor once they pass the crashed car's distance", () => {
    expect(outcome(at(920, false), at(900, true))).toBe(0);
    expect(outcome(at(900, true), at(920, false))).toBe(1);
  });

  it("gives the win to whoever drove further when both crash", () => {
    expect(outcome(at(400, true), at(900, true))).toBe(1);
    expect(outcome(at(905, true), at(900, true))).toBe("draw");
  });
});

describe("Yellow car challenge", () => {
  it("randomly paints about one car in ten yellow and assigns unique IDs", () => {
    const r = createRoad(394);
    let yellow = 0;
    let count = 0;
    let adjacent = false;
    let previous = false;
    for (let i = 0; i < 10000; i++) {
      r.traffic = [];
      r.nextIn = 0;
      stepRoad(r, DT);
      for (const car of r.traffic) {
        expect(car.id).toBe(++count);
        if (car.paint === 0) {
          yellow++;
          if (previous) adjacent = true;
        }
        previous = car.paint === 0;
      }
    }
    expect(yellow / count).toBeGreaterThan(0.09);
    expect(yellow / count).toBeLessThan(0.11);
    expect(adjacent).toBe(true);
  });
  it.each([
    [-CAR_H, -50],
    [-CAR_H + 0.51, 100],
    [H - 1, 100],
    [H - 0.4, -50],
    [H + 1, -50],
  ])("judges rendered pixels at y=%s", (y, points) => {
    const r = createRoad(0);
    r.traffic = [{ id: 1, lane: 1, y, paint: 0 }];
    expect(spotYellow(r)).toBe(points);
  });
  it("allows one award per visible yellow ID and penalizes empty presses", () => {
    const r = createRoad(0);
    r.traffic = [{ id: 1, lane: 0, y: 0, paint: 1 }];
    expect(spotYellow(r)).toBe(-50);
    expect(r.bonus).toBe(-50);
    r.traffic.push({ id: 2, lane: 1, y: 0, paint: 0 }, { id: 3, lane: 2, y: 0, paint: 0 });
    expect([spotYellow(r), spotYellow(r), spotYellow(r)]).toEqual([100, 100, -50]);
    expect(r.bonus).toBe(100);
    r.crashed = true;
    expect(spotYellow(r)).toBe(0);
  });
  it("keeps the finish line unchanged and compares combined totals", () => {
    const a = createRoad(1),
      b = createRoad(1);
    a.crashed = true;
    a.bonus = 100;
    expect(outcome(a, b)).toBeNull();
    b.distance = 10;
    expect(outcome(a, b)).toBe(0);
    b.distance = 1000;
    expect(outcome(a, b)).toBe("draw");
    b.distance = 1010;
    expect(outcome(a, b)).toBe(1);
  });
});
