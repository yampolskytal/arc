import type { Pose } from "./engine";

const inks: Record<string, string> = {
  k: "#120f20",
  h: "#241a30",
  n: "#473853",
  b: "#776481",
  g: "#9c9eac",
  c: "#bcd6dc",
  w: "#fff6de",
  a: "#ffdb74",
  y: "#ffac4f",
  o: "#d56839",
  s: "#ffbf91",
  t: "#bc6447",
  l: "#ff9376",
  r: "#eb3240",
  d: "#a11835",
  m: "#631830",
  v: "#381529",
  f: "#75f4ef",
  p: "#ff759e",
};

type Ctx = CanvasRenderingContext2D;
const round = Math.round;
function brush(ctx: Ctx) {
  function box(col: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = inks[col]!;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  function stamp(rows: string[], x: number, y: number, scale = 1) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] !== ".") box(row[i]!, x + i * scale, y + j * scale, scale, scale);
    });
  }
  function stroke(col: string, x: number, y: number, u: number, v: number, size: number) {
    const steps = Math.max(1, Math.abs(u - x), Math.abs(v - y));
    const offset = Math.floor(size / 2);
    for (let i = 0; i <= steps; i++)
      box(
        col,
        2 * round((x + ((u - x) * i) / steps - offset) / 2),
        2 * round((y + ((v - y) * i) / steps - offset) / 2),
        size,
        size,
      );
  }
  return { box, stamp, stroke };
}

const sign = [
  "wwwww.w...w.www.wwww.wwwww",
  "..w...w...w..w..w......w..",
  "..w...w.w.w..w..wwww...w..",
  "..w...w.w.w..w.....w...w..",
  "..w....w.w..www.wwww...w..",
];
export function scenery(ctx: Ctx) {
  const { box, stamp } = brush(ctx);
  const { width: w, height: h } = ctx.canvas;
  const mid = round(w / 2);
  const floor = round(h * 0.5) + 10;
  const sy = Math.max(2, floor - 44);

  box("m", 0, 0, w, floor);
  box("v", 0, 0, w, sy + 4);
  box("y", 0, sy + 4, w, 2);
  box("c", 0, floor - 21, w, 2);
  if (sy >= 19) {
    const ball = round(sy / 2);
    box("k", mid - 1, 0, 2, ball);
    box("c", mid - 3, ball - 5, 6, 10);
    box("c", mid - 5, ball - 3, 10, 6);
    box("w", mid - 3, ball - 3, 4, 4);
  }
  for (const dir of [-1, 1]) {
    const width = mid - 13;
    const start = dir < 0 ? 0 : mid + 13;
    box("r", start, floor - 16, width, 14);
    box("d", start, floor - 7, width, 3);
    box("g", start, floor - 2, width, 2);
    for (let offset = 10; offset < width - 8; offset += 32) {
      const x = dir < 0 ? offset : w - offset;
      box("k", x - 1, 0, 2, floor - 32);
      box("y", x - 4, floor - 33, 8, 4);
      box("a", x - 6, floor - 29, 12, 2);
      box("g", x - 2, floor - 10, 4, 10);
      box("w", x - 8, floor - 12, 16, 3);
    }
  }
  box("r", mid - 21, sy, 42, 14);
  box("k", mid - 19, sy + 2, 38, 10);
  stamp(sign, mid - 13, sy + 4);
  box("v", mid - 13, floor - 22, 26, 22);
  box("a", mid - 4, floor - 18, 8, 2);
  box("y", mid - 6, floor - 16, 12, 16);
  box("w", mid - 4, floor - 14, 8, 4);
  box("k", mid - 4, floor - 8, 8, 8);

  // The squares widen toward the front of the stage.
  for (let y = floor, row = 0; y < h; row++) {
    const size = 12 + row * 4;
    const depth = 6 + row * 2;
    for (let i = -Math.ceil(mid / size); mid + i * size < w; i++)
      box((i + row) % 2 === 0 ? "w" : "k", mid + i * size, y, size, depth);
    y += depth;
  }
}

const quiff = [".kkkk.", "kkkss.", "kkssks", "kkssss", "kkstts", "kk.ss."];
const bob = [".kkkk.", "kkkkkk", "kssssk", "kskskk", "kssrsk", "kksskk"];
const jacket = ["hhwwhh", "hhwwhh", "hhwhhh", "hhhhhh", ".hhhh.", ".hhhh."];
const blouse = ["wwssww", "wwwwww", "wwwwww", ".wwww.", ".wwww.", ".wwww."];

// Pixel strokes join hand-drawn sprite parts. Every joint is snapped before drawing.
export function dancer(ctx: Ctx, id: 0 | 1, pose: Pose) {
  const { box, stamp, stroke } = brush(ctx);
  const { width: w, height: h } = ctx.canvas;
  const side = id === 0 ? 1 : -1;
  const { step, reach } = pose;
  const low = Math.max(0, -reach),
    up = Math.max(0, reach);
  const x = round(w / 2) - side * round(Math.min(w * 0.239, 30));
  const feet = round(h / 2) + 23;
  const hip = x + round(step * 5 - side * low * 3);
  const chest = x + round(step * 8 + side * low * 2);
  const y = feet - 32 + id + round(low * 7 - up);
  const tag = id === 0 ? "f" : "p";
  for (const leg of [-1, 1]) {
    const foot = x + leg * (6 - id) + round(step * (leg * step > 0 ? 8 : 3));
    const knee = hip + leg * (4 - id) + round(step * 4 + leg * low * 6);
    const ky = feet - 10 + round(low * 3),
      ankle = feet - 2 - round(Math.max(0, -step * leg) * 4);
    const thickness = id === 0 ? 6 : 4;
    stroke("h", hip + leg * 2, y + 13, knee, ky, thickness);
    stroke("h", knee, ky, foot, ankle, thickness);
    const toe = foot + (leg < 0 ? -5 : -2);
    box("k", toe, ankle, 8, 3);
    box("g", toe, ankle + 3, 8);
  }
  box("h", hip - 5, y + 11, 10, 5);
  for (const arm of [-1, 1]) {
    const lead = Math.max(0, step * arm),
      back = Math.max(0, -step * arm);
    const elbow = chest + arm * round(10 + lead * 2 + up);
    const ey = y + round(7 - up * 10 - lead * 5 + low * 2);
    const hand = Math.max(
      5,
      Math.min(
        w - 6,
        chest + arm * round(7 + lead * 8 + (up * 4 + low * 7) * (1 - lead) - back * 2),
      ),
    );
    const hy =
      y +
      round(
        (arm === side ? 3 : 10) * (1 - up) * (1 - lead) -
          up * (arm === side ? 12 : 9) -
          lead * 4 +
          low * 6 -
          back * 3,
      );
    stroke(id === 0 ? "h" : "s", elbow, ey, hand, hy, 4);
    stroke(id === 0 ? "h" : "w", chest + arm * 4, y + 2, elbow, ey, 6);
    box("s", hand - 2, hy - 2, 4, 4);
    if (up > 0.3) {
      box("s", hand - arm, hy - 4, 2, 4);
      box("s", hand - arm * 2 - 1, hy, 3);
    } else if (lead > 0.25 || low > 0.3) box("s", hand + (arm === 1 ? 1 : -5), hy - 2, 4, 2);
  }
  const top = id === 0 ? jacket : blouse;
  top.forEach((row, i) => stamp([row], chest - 6 + round(((hip - chest) * i) / 5), y + i * 2, 2));
  stamp(id === 0 ? quiff : bob, chest - 6 + side, y - 11, 2);
  box("k", x - 6, feet + 4, 13, 7);
  box(tag, x - 6, feet + 4, 1, 7);
  box(tag, x + 6, feet + 4, 1, 7);
  const number =
    id === 0 ? [".X.", "XX.", ".X.", ".X.", "XXX"] : ["XXX", "..X", "XXX", "X..", "XXX"];
  const label = ["XXX", "X.X", "XXX", "X..", "X.."].map((r, i) =>
    (r + "." + number[i]).replaceAll("X", tag),
  );
  stamp(label, x - 3, feet + 5);
}
