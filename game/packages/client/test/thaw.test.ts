import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_SEATS, NO_INPUT, STATUS, createWorld, devSpawnEnemy, keepStatues, step } from '@wizard-sim/sim';
import { shiverOf, thawOf, THAW_WARN } from '../src/art/thaw';
import { BodyTrack } from '../src/view3d/bodies-track';

describe('the ice before it breaks', () => {
  it('is whole until the last second, then gives steadily', () => {
    const long = STATUS.freezeShort * 60;
    expect(thawOf(long, long)).toBe(0);
    expect(thawOf(THAW_WARN * 60, long)).toBe(0);
    expect(thawOf(30, long)).toBeCloseTo(0.5, 1);
    expect(thawOf(1, long)).toBeGreaterThan(0.95);
    expect(thawOf(0, long)).toBe(0);
  });

  it('leaves ice held at 1 s whole (the cold store, the quarry)', () => {
    expect(THAW_WARN).toBeLessThanOrEqual(1);
    expect(thawOf(59, 600)).toBe(0);
  });

  it('gives a short freeze a short warning', () => {
    expect(thawOf(40, 72)).toBe(0);
    expect(thawOf(14, 72)).toBeGreaterThan(0.4);
  });

  it('shakes harder each time, and never past its full swing', () => {
    const top = (a: number, b: number) => { let m = 0; for (let k = a; k < b; k += 0.004) for (let t = 0; t < 0.1; t += 0.005) m = Math.max(m, Math.abs(shiverOf(k, t))); return m; };
    const [a, b, c] = [top(0, 0.3), top(0.3, 0.65), top(0.65, 1)];
    expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); expect(c).toBeLessThanOrEqual(1);
  });

  it('is on the body the view draws, in its freeze\'s last second only', () => {
    const w = createWorld(1, 1), track = new BodyTrack();
    const i = devSpawnEnemy(w, ARCH.swarmer, 5, 5);
    expect(w.bodies.kind[i]).toBe(KIND.enemy);
    w.bodies.frozen[i] = 120;
    const thaw: number[] = [];
    for (let k = 0; k < 125; k++) {
      track.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); track.afterStep(w);
      thaw.push(track.rigState(w, i, w.clock[0] / 60, w.clock[0] / 60).thaw);
    }
    expect(thaw[60]).toBe(0);
    expect(thaw[110]).toBeGreaterThan(0.7);
    expect(thaw[121]).toBe(0);
  });

  it('never starts on a body the cold store holds', () => {
    const w = createWorld(1, 1), track = new BodyTrack(), i = devSpawnEnemy(w, ARCH.swarmer, 5, 5);
    w.bodies.frozen[i] = 90;
    let most = 0;
    for (let k = 0; k < 200; k++) {
      keepStatues(w);
      track.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); track.afterStep(w);
      most = Math.max(most, track.rigState(w, i, w.clock[0] / 60, w.clock[0] / 60).thaw);
    }
    expect(w.bodies.frozen[i]).toBe(59);
    expect(most).toBe(0);
  });
});
