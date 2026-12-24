import { describe, it, expect } from "vitest";
import {
  createWorld,
  step,
  launch,
  fireLaser,
  paddleWidth,
  rollPower,
  PADDLE_W,
  PADDLE_Y,
  H,
  TOP,
  type Power,
  type World,
} from "@/games/brickBlaster/engine";

function game(rows = [".....p....."]) {
  const w = createWorld({ color: "c", rows }, 1, () => 1);
  launch(w);
  return w;
}
function catchDrop(w: World, kind: Power) {
  w.drops.push({ x: w.paddleX, y: PADDLE_Y - 4, kind });
  return step(w, 0.001);
}
describe("falling items", () => {
  it("uses a 14% drop chance and weights common drops over lives", () => {
    let count = 0;
    for (let i = 0; i < 1000; i++) if (rollPower(() => i / 1000)) count++;
    expect(count).toBe(140);
    expect(rollPower(() => 0)).toBe("wide");
    let draw = 0;
    expect(rollPower(() => (draw++ ? 0.99 : 0))).toBe("life");
  });
  it("drops on destruction, falls straight down and misses harmlessly", () => {
    const w = game([".....c.....", ".....c....."]);
    w.rng = () => 0;
    Object.assign(w.ball, { x: 86, y: TOP + 16, vx: 0, vy: -125 });
    step(w, 0.01);
    const item = w.drops[0]!;
    const y = item.y;
    step(w, 0.1);
    expect(item.x).toBe(88);
    expect(item.y).toBeGreaterThan(y);
    item.x = 0;
    item.y = H + 3;
    expect(step(w, 0.03).lost).toBe(false);
    expect(w.drops).toHaveLength(0);
    expect(w.effects.wide).toBe(0);
  });
  it("caps splits, promotes survivors and charges only the last loss", () => {
    const w = game();
    catchDrop(w, "multi");
    catchDrop(w, "multi");
    expect(w.extra.length).toBe(2);
    expect(w.extra[0]!.vx).not.toEqual(w.extra[1]!.vx);
    w.ball.y = H + 2;
    expect(step(w, 0.001).lost).toBe(false);
    expect(w.extra.length).toBe(1);
    w.extra[0]!.y = w.ball.y = H + 2;
    expect(step(w, 0.001).lost).toBe(true);
    expect(step(w, 0.01).lost).toBe(false);
  });
  it("refreshes without stacking, expires on active time and resets", () => {
    const w = game();
    catchDrop(w, "wide");
    catchDrop(w, "wide");
    expect(paddleWidth(w)).toBe(48);
    expect(w.effects.wide).toBe(12);
    catchDrop(w, "slow");
    catchDrop(w, "laser");
    catchDrop(w, "fire");
    expect(w.effects.laser).toBeCloseTo(10);
    expect(w.effects.fire).toBe(8);
    const before = w.ball.x;
    step(w, 0.1);
    expect(w.ball.x - before).toBeCloseTo(w.ball.vx * 0.065);
    w.ball.vx = w.ball.vy = 0;
    step(w, 8);
    expect(w.effects.slow + w.effects.fire).toBe(0);
    expect(w.effects.laser).toBeGreaterThan(0);
    step(w, 4);
    expect(paddleWidth(w)).toBe(PADDLE_W);
    expect(w.effects.laser).toBe(0);
    expect(catchDrop(w, "life").lives).toBe(1);
    expect(game().effects).toEqual({ wide: 0, slow: 0, laser: 0, fire: 0 });
  });
  it("fires only when enabled and destroys a different colour once", () => {
    const w = game();
    fireLaser(w);
    expect(w.lasers).toHaveLength(0);
    catchDrop(w, "laser");
    fireLaser(w);
    fireLaser(w);
    expect(w.lasers).toHaveLength(1);
    expect(step(w, 0.8).destroyed).toBe(1);
    expect(w.remaining).toBe(0);
  });
  it("clears multiple colours with fire and counts the final brick once with multiple balls", () => {
    const w = game([".....p.....", ".....y....."]);
    catchDrop(w, "multi");
    catchDrop(w, "fire");
    Object.assign(w.ball, { x: 86, y: TOP + 17, vx: 0, vy: -125 });
    Object.assign(w.extra[0]!, w.ball);
    expect(step(w, 0.15)).toMatchObject({ destroyed: 2, lost: false });
    expect(w.remaining).toBe(0);
    expect(w.ball.vy).toBeLessThan(0);
  });
});
