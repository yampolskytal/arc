import { CAR_H, CAR_Y, laneX, seededRandom, spotYellow, steer, type Road } from "./engine";

/** Separate reaction clock and random stream so decisions never change traffic. */
export function computerDriver(seed: number) {
  const random = seededRandom(seed ^ 0x21bd);
  let delay = 0.35;
  let considered = 0;
  return (road: Road, dt: number) => {
    if (road.crashed) return 0;
    delay -= dt;
    if (delay > 0) return 0;
    delay = 0.18 + random() * 0.2;
    const visible = road.traffic.filter((car) => car.y >= 0 && car.y < CAR_Y + CAR_H);
    const yellow = visible.find((car) => car.paint === 0 && car.id > considered);
    let points = 0;
    if (yellow) {
      considered = yellow.id;
      if (random() < 0.66) points = spotYellow(road);
    }
    if (road.carX !== laneX(road.lane)) return points;
    const ahead = visible.filter((car) => car.y + CAR_H < CAR_Y);
    const nearest = Math.max(...ahead.map((car) => car.y));
    const blocked = new Set(ahead.filter((car) => car.y === nearest).map((car) => car.lane));
    if (!blocked.has(road.lane)) return points;
    const safe = [0, 1, 2]
      .filter((lane) => !blocked.has(lane))
      .sort((a, b) => Math.abs(a - road.lane) - Math.abs(b - road.lane))[0];
    if (safe === undefined) return points;
    const dir = Math.sign(safe - road.lane);
    if (!visible.some((car) => car.lane === road.lane + dir && car.y + CAR_H >= CAR_Y))
      steer(road, dir);
    return points;
  };
}
