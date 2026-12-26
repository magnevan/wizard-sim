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
