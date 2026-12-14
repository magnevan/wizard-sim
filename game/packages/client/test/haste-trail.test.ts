import { expect, it } from 'vitest';
import { HasteTrail } from '../src/view3d/fx/sigil-body';

it('bends through a turn and keeps the old tail during a reversal', () => {
  const trail = new HasteTrail();
  for (let tick = 1; tick <= 60; tick++) trail.record(tick, 6, 0);
  trail.record(61, -6, 0);
  expect(trail.path(61)[1].x).toBeLessThan(0);
  for (let tick = 62; tick <= 72; tick++) trail.record(tick, -6, 0);
  const reversed = trail.path(72);
  expect(reversed[5].x).toBeGreaterThan(0);
  expect(reversed[30].x).toBeLessThan(0);

  for (let tick = 61; tick <= 72; tick++) trail.record(tick, 0, 6);
  const turn = trail.path(72);
  expect(turn[5].x).toBe(0);
  expect(turn[5].z).toBeLessThan(0);
  expect(turn[10].dx).toBeGreaterThan(0);
  expect(turn[10].dz).toBeGreaterThan(0);
  expect(turn[30].x).toBeLessThan(0);
});

it('preserves the tail across a 180-tick rewind and replaces predictions on replay', () => {
  const replay = new HasteTrail(), clean = new HasteTrail();
  for (let tick = 1; tick <= 300; tick++) {
    replay.record(tick, 6, 0);
    clean.record(tick, 6, 0);
  }
  for (let tick = 301; tick <= 480; tick++) replay.record(tick, -6, 0);
  expect(replay.path(300)).toEqual(clean.path(300));
  for (let tick = 301; tick <= 480; tick++) {
    const speed = tick < 315 ? 0 : 6;
    replay.record(tick, 0, speed);
    clean.record(tick, 0, speed);
    if (tick === 323 || tick === 480) expect(replay.path(tick)).toEqual(clean.path(tick));
  }
});

it('gates the trail on resolved movement and replaces a predicted stop on replay', () => {
  const trail = new HasteTrail();
  trail.step(1, 0.08, 0, true);
  expect(trail.motion(1)).toBe(0);
  trail.step(2, 0.16, 0, true);
  expect(trail.motion(2)).toBe(1);
  trail.step(3, 0.16, 0, true);
  expect(trail.motion(3)).toBe(0);
  trail.step(3, 0.24, 0, true);
  expect(trail.motion(3)).toBe(1);
  trail.step(4, 0.241, 0, true);
  expect(trail.motion(4)).toBe(0);
  trail.step(5, 4, 0, true);
  expect(trail.motion(5)).toBe(0);
  trail.step(6, 4.08, 0, false);
  trail.step(7, 4.16, 0, true);
  expect(trail.motion(7)).toBe(0);
});
