import { describe, expect, it } from 'vitest';
import { createState, hop, step, checkLanding, loseLife, nextLevel, speedMultiplier, COUCHES, ROWS, VIEW_ROWS, CELL, cameraTop, zoneFor } from '../games/roadHopper/engine';
describe('Road Hopper', () => {
  it('extends the world beyond the viewport and hides the goal at the start', () => {
    expect(ROWS).toBe(32); expect(VIEW_ROWS).toBe(8);
    expect(cameraTop(ROWS - 1)).toBe(24 * CELL);
    expect(cameraTop(20)).toBe(14 * CELL);
    expect(cameraTop(0)).toBe(0);
    expect(cameraTop(20)).toBeLessThan(cameraTop(21));
  });
  it('places hazards only in hazardous zones throughout the longer crossing', () => {
    const s = createState();
    for (let row = 1; row < ROWS; row++) {
      const dangerous = ['road', 'zombie', 'space'].includes(zoneFor(row));
      expect(s.movers.some(m => m.row === row)).toBe(dangerous);
    }
    expect(zoneFor(31)).toBe('start'); expect(zoneFor(30)).toBe('start');
    expect(zoneFor(16)).toBe('median'); expect(zoneFor(8)).toBe('space');
  });
  it('resets the following camera after a collision or couch landing', () => {
    const s = createState(); s.phase = 'playing'; s.row = 12;
    loseLife(s, 'zombie'); expect(cameraTop(s.row)).toBe(24 * CELL);
    s.grace = 0; s.row = 0; s.x = 1.5; checkLanding(s);
    expect(cameraTop(s.row)).toBe(24 * CELL); expect(s.filled).toEqual([1]);
  });
  it('starts with three lives and a full countdown, paused until a hop', () => {
    const s = createState(); step(s, 10); expect(s.lives).toBe(3); expect(s.time).toBe(60);
    hop(s, 'left'); step(s, 0.14); expect(s.time).toBeCloseTo(59.86);
  });
  it('hops one grid cell, rejects a second mid-hop and stays in bounds', () => {
    const s = createState(); expect(hop(s, 'left')).toBe(true); expect(s.x).toBe(3.5); expect(hop(s, 'up')).toBe(false);
    step(s, 0.14); s.x = 0.5; expect(hop(s, 'left')).toBe(false); expect(hop(s, 'down')).toBe(false);
  });
  it('scores forward progress only once per crossing', () => {
    const s = createState(); s.movers = []; hop(s, 'up'); step(s, .14); expect(s.score).toBe(10);
    hop(s, 'down'); step(s, .14); hop(s, 'up'); step(s, .14); expect(s.score).toBe(10);
  });
  it.each(['car','chair','van','scooter','zombie','barrel'] as const)('loses a life on %s', kind => {
    const s = createState(); s.phase = 'playing'; s.row = kind === 'zombie' || kind === 'barrel' ? 10 : 25;
    s.movers = [{ row: s.row, x: 4, width: 1, speed: 0, kind }]; checkLanding(s);
    expect(s.lives).toBe(2); expect(s.row).toBe(ROWS - 1); expect(s.time).toBe(60); expect(s.sound).toBe('crash');
  });
  it('void loses a life, but a moving platform carries the player', () => {
    const s = createState(); s.phase = 'playing'; s.row = 2; s.movers = []; checkLanding(s); expect(s.lives).toBe(2);
    s.grace = 0; s.row = 2; s.movers = [{ row: 2, x: 4, width: 2, speed: 1, kind: 'satellite' }];
    step(s, .1); expect(s.x).toBeCloseTo(4.6); expect(s.lives).toBe(2);
  });
  it('timeout consumes a life and resets the crossing timer', () => {
    const s = createState(); s.phase = 'playing'; s.time = .1; step(s, .2);
    expect(s.lives).toBe(2); expect(s.time).toBe(60);
  });
  it('three failed crossings end the run with a dry quip', () => {
    const s = createState(); for (let i=0;i<3;i++) loseLife(s,'chair'); expect(s.phase).toBe('over'); expect(s.quip).toBe('Watch out for the chair.');
  });
  it.each(['briefcase','burger','shake'] as const)('%s is worth 100 on the median', kind => {
    const s = createState(); s.phase = 'playing'; s.row = 16; s.bestRow = 16; s.bonus = {col:4,kind};
    checkLanding(s); expect(s.score).toBe(100); expect(s.bonus).toBeNull();
  });
  it('fills all four couches to clear a level and preserves lives and score for the next', () => {
    const s = createState(); s.phase = 'playing';
    for (const col of COUCHES) { s.x=col+.5; s.row=0; checkLanding(s); }
    expect(s.phase).toBe('clear'); expect(s.filled).toHaveLength(4); expect(s.score).toBe(3000);
    const next=nextLevel(s); expect(next.level).toBe(2); expect(next.score).toBe(3000); expect(next.lives).toBe(3); expect(next.filled).toEqual([]);
  });
  it('occupied couches and gaps are not safe goals', () => {
    for (const col of [1,2]) { const s=createState(); s.phase='playing'; s.filled=[1]; s.row=0; s.x=col+.5; checkLanding(s); expect(s.lives).toBe(2); }
  });
  it('higher selectable levels move hazards faster and start with zero score', () => {
    const easy=createState(), hard=createState(8); expect(hard.level).toBe(8); expect(hard.score).toBe(0);
    expect(speedMultiplier(8)).toBeGreaterThan(speedMultiplier(1)); expect(Math.abs(hard.movers[0]!.speed)).toBeGreaterThan(Math.abs(easy.movers[0]!.speed));
  });
  it('spawns an occasional median bonus and removes it after its lifetime', () => {
    const s=createState(); s.phase='playing'; step(s,5,()=>.5); expect(s.bonus).toEqual({col:4,kind:'burger'});
    step(s,7,()=>.5); expect(s.bonus).toBeNull();
  });
});
