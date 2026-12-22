import { CELL, ROWS, COUCHES, H, W, cameraTop, zoneFor, type State, type Mover } from './engine';
const P: Record<string, string> = { k: '#141725', w: '#e6e8df', n: '#7c8593', d: '#3c4352', r: '#f04952', y: '#ffe36d', b: '#5286c9', s: '#e7b28c', g: '#93aa66', c: '#78e0e8', o: '#b18652' };
const GUY = ['...kkkk...', '...ssss...', '...sksk...', '...ssss...', '..rrrrrr..', '.ssrrrrss.', '.ssrrrrss.', '...bbbb...', '...bbbb...', '..bb..bb..', '..bb..bb..', '..ww..ww..'];
const ZOMBIE = ['..gggg..', '..gkgk..', '..gggg..', '.nnggnn.', 'ggnnnngg', '..nnnn..', '..dd.dd.', '..dd.dd.'];
const CHAIR = ['..oooo....', '..okko....', '..oooo....', '..o..o....', '..oooooo..', '..oooooo..', '..o.o..o..', '..o.o..o..', '..o.o..o..'];
function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) { ctx.fillStyle = P[color] ?? color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
function sprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number) { rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') rect(ctx, c, x + i, y + j, 1, 1); })); }
function mover(ctx: CanvasRenderingContext2D, m: Mover, time: number) {
  const x = m.x * CELL, y = m.row * CELL + 5, w = m.width * CELL;
  if (m.kind === 'chair') {
    ctx.save(); ctx.translate(x + w / 2, y + 5); ctx.rotate(time * m.speed * 2); sprite(ctx, CHAIR, -5, -5); ctx.restore();
  } else if (m.kind === 'zombie') { sprite(ctx, ZOMBIE, x + 2, y); sprite(ctx, ZOMBIE, x + 11, y + 1); }
  else if (m.kind === 'barrel') { rect(ctx, 'o', x + 3, y - 1, 14, 12); rect(ctx, 'y', x + 3, y + 2, 14, 2); rect(ctx, 'k', x + 8, y + 5, 5, 4); }
  else if (m.kind === 'car' || m.kind === 'van' || m.kind === 'scooter') {
    const scooter = m.kind === 'scooter';
    rect(ctx, 'k', x + 3, y + 9, 5, 3); rect(ctx, 'k', x + w - 8, y + 9, 5, 3);
    rect(ctx, m.kind === 'van' ? 'w' : 'r', x + 1, y + 4, w - 2, scooter ? 5 : 8);
    rect(ctx, 'c', x + 8, y, scooter ? 4 : 12, 5);
    rect(ctx, 'y', x + (m.speed > 0 ? w - 3 : 1), y + 6, 2, 2);
    if (!scooter) rect(ctx, 's', x + 10, y + 2, 3, 3);
  } else if (m.kind === 'rock') {
    rect(ctx, 'd', x + 2, y - 1, w - 4, 12); rect(ctx, 'n', x + 5, y - 3, w - 10, 12);
    for (let i = 0; i < 4; i++) rect(ctx, 'd', x + 7 + i * 9, y + i % 2 * 3, 4, 2);
  } else if (m.kind === 'satellite') {
    rect(ctx, 'b', x + 1, y, 15, 10); rect(ctx, 'b', x + w - 16, y, 15, 10);
    for (let i = 0; i < 3; i++) { rect(ctx, 'c', x + 3 + i * 4, y + 2, 1, 6); rect(ctx, 'c', x + w - 14 + i * 4, y + 2, 1, 6); }
    rect(ctx, 'w', x + 16, y + 2, w - 32, 7); rect(ctx, 'n', x + w / 2, y - 4, 1, 15);
  } else {
    rect(ctx, 'n', x + 1, y - 2, w - 2, 13); rect(ctx, 'w', x + 4, y - 3, w - 8, 13);
    rect(ctx, 'c', x + 10, y, w - 20, 5); rect(ctx, 'k', x + 15, y + 1, 3, 3);
  }
}
export function draw(ctx: CanvasRenderingContext2D, s: State, clock: number, reduced: boolean) {
  rect(ctx, 'k', 0, 0, W, H);
  const progress = reduced ? 1 : 1 - s.hop / 0.14;
  const playerRow = s.hop > 0 ? s.fromRow + (s.row - s.fromRow) * progress : s.row;
  ctx.save();
  ctx.translate(0, -Math.round(cameraTop(playerRow)));
  for (let row = 0; row < ROWS; row++) {
    const y = row * CELL;
    if (row === 0) { rect(ctx, '#40373d', 0, y, W, CELL); rect(ctx, 'o', 0, y + 18, W, 2); }
    else if (zoneFor(row) === 'space') {
      rect(ctx, '#111626', 0, y, W, CELL);
      for (let i = 0; i < 12; i++) rect(ctx, i % 3 ? 'n' : 'w', (i * 37 + row * 13) % W, y + (i * 7) % CELL, 1, 1);
    } else if (zoneFor(row) === 'zombie') {
      rect(ctx, '#42473b', 0, y, W, CELL);
      for (let x = 0; x < W; x += 10) { rect(ctx, 'y', x, y, 5, 2); rect(ctx, 'k', x + 5, y, 5, 2); }
      rect(ctx, 'd', 18 + row * 11, y + 9, 24, 1);
    } else if (zoneFor(row) === 'median') {
      for (let x = 0; x < W; x += 5) for (let z = 0; z < CELL; z += 5) rect(ctx, (x + z) % 10 ? 'r' : 'w', x, y + z, 5, 5);
    } else if (zoneFor(row) === 'road') {
      rect(ctx, '#252a37', 0, y, W, CELL);
      for (let x = 4; x < W; x += 26) rect(ctx, 'n', x, y + 18, 12, 1);
    } else {
      rect(ctx, 'd', 0, y, W, CELL);
      for (let x = 0; x < W; x += 20) { rect(ctx, 'n', x, y, 19, 2); rect(ctx, 'k', x, y + 10, 1, 10); }
    }
  }
  for (const col of COUCHES) {
    const x = col * CELL;
    rect(ctx, 'n', x - 2, 5, 24, 11); rect(ctx, 'd', x + 1, 7, 18, 6); rect(ctx, 'w', x - 1, 5, 2, 9); rect(ctx, 'w', x + 19, 5, 2, 9);
    if (s.filled.includes(col)) sprite(ctx, GUY, x + 5, 2);
    rect(ctx, 'k', x + 4, 14, 12, 5); rect(ctx, s.filled.includes(col) ? 'c' : 'b', x + 5, 14, 10, 3);
    if (s.filled.includes(col)) { ctx.globalAlpha = 0.2; rect(ctx, 'c', x, 0, 20, 18); ctx.globalAlpha = 1; }
  }
  s.movers.filter(m => m.row * CELL + CELL >= cameraTop(playerRow) && m.row * CELL < cameraTop(playerRow) + H).forEach(m => mover(ctx, m, reduced ? 0 : clock));
  if (s.bonus) {
    const x = s.bonus.col * CELL + 5, y = 16 * CELL + 5;
    ctx.globalAlpha = 0.25; rect(ctx, 'y', x - 3, y - 3, 16, 16); ctx.globalAlpha = 1;
    if (s.bonus.kind === 'briefcase') { rect(ctx, 'y', x, y + 3, 10, 7); rect(ctx, 'o', x + 3, y, 4, 3); rect(ctx, 'w', x + 4, y + 5, 2, 2); }
    else if (s.bonus.kind === 'burger') { rect(ctx, 'y', x, y + 1, 10, 3); rect(ctx, 'g', x, y + 4, 10, 1); rect(ctx, 'o', x, y + 5, 10, 2); rect(ctx, 'y', x, y + 7, 10, 2); }
    else { rect(ctx, 'w', x + 2, y + 2, 7, 9); rect(ctx, 'r', x + 3, y + 4, 5, 2); rect(ctx, 'c', x + 6, y - 2, 1, 5); }
  }
  if (s.phase !== 'over' && (s.grace <= 0 || Math.floor(clock * 10) % 2 === 0)) {
    const x = s.fromX + (s.x - s.fromX) * progress;
    const row = s.fromRow + (s.row - s.fromRow) * progress;
    const lift = reduced ? 0 : Math.sin(progress * Math.PI) * 3;
    // Once landed on a platform, follow its carried position rather than interpolating.
    sprite(ctx, GUY, (s.hop > 0 ? x : s.x) * CELL - 5, (s.hop > 0 ? row : s.row) * CELL + 4 - lift);
  }
  ctx.restore();
}
