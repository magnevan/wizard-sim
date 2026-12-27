import { describe, expect, it } from 'vitest';
import { ARCH, createWorld, devSpawnEnemy } from '@wizard-sim/sim';
import { BodyTrack } from '../src/view3d/bodies-track';

/** How far an archer who faces +x has stepped (art px) after a second of moving along (dx, dy). */
function stepped(dx: number, dy: number): number {
  const w = createWorld(1, 1), track = new BodyTrack(), i = devSpawnEnemy(w, ARCH.caster, 5, 5);
  track.beforeStep(w); track.afterStep(w);
  for (let k = 0; k < 60; k++) {
    track.beforeStep(w);
    w.clock[0]++; w.bodies.face[i] = 0; w.bodies.x[i] += dx / 60; w.bodies.y[i] += dy / 60;
    track.afterStep(w);
  }
  return track.rigState(w, i, w.clock[0] / 60, w.clock[0] / 60).dist;
}

describe('the way a body steps', () => {
  it('is backwards when it backs away from what it faces', () => {
    expect(stepped(3, 0)).toBeGreaterThan(40);
    expect(stepped(-3, 0)).toBeLessThan(-40);
    expect(stepped(-3, 2)).toBeLessThan(-40);
  });
  it('is forwards when it goes sideways', () => { expect(stepped(0, 3)).toBeGreaterThan(40); });
});

/** The legs an archer who faces +x shows, tick by tick, as it goes along x at these speeds (u/s). */
function legs(speeds: readonly number[]): { spd: number; dist: number }[] {
  const w = createWorld(1, 1), track = new BodyTrack(), i = devSpawnEnemy(w, ARCH.caster, 5, 5);
  track.beforeStep(w); track.afterStep(w);
  return speeds.map((v) => {
    track.beforeStep(w);
    w.clock[0]++; w.bodies.face[i] = 0; w.bodies.x[i] += v / 60;
    track.afterStep(w);
    const { spd, dist } = track.rigState(w, i, w.clock[0] / 60, w.clock[0] / 60);
    return { spd, dist };
  });
}
const swaps = (l: readonly { spd: number }[]): number => l.filter((s, k) => k && s.spd !== l[k - 1].spd).length;

describe('the legs of a body whose speed wavers', () => {
  it('keep to one gait around the speed between a walk and a run', () => {
    expect(swaps(legs(Array.from({ length: 240 }, (_, k) => (k % 40 < 20 ? 2.2 : 2.8))).slice(60))).toBe(0);
  });
  it('do not stop for a hitch in the way', () => {
    expect(swaps(legs(Array.from({ length: 240 }, (_, k) => (k % 60 < 5 ? 0 : 1.2))).slice(30))).toBe(0);
  });
  it('do not step backwards for a push', () => {
    const l = legs(Array.from({ length: 240 }, (_, k) => (k % 30 < 25 ? 2 : -2)));
    expect(l.every((s, k) => !k || s.dist >= l[k - 1].dist)).toBe(true);
  });
  it('do run, walk and stand', () => {
    const l = legs([...Array(60).fill(4.2), ...Array(60).fill(1.2), ...Array(60).fill(0)]);
    expect([l[59].spd, l[119].spd, l[179].spd]).toEqual([1, 0.5, 0]);
  });
});
