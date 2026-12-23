/** The camera's look round at the harbor (view3d/harbor-look.ts): nobody's view may jump. */
import { describe, expect, it } from 'vitest';
import { BAY, IS, T, byStore, createWorld } from '@wizard-sim/sim';
import { HarborLook } from '../src/view3d/harbor-look';

describe('the look round', () => {
  const w = createWorld(5, 1, { room: 'opening', checkpoint: 'lighthouse' });
  const pulls = (dy: (t: number) => number): number[] => {
    const look = new HarborLook(), out: number[] = [];
    for (let t = 1; t <= T(BAY.look); t++) { w.ice!.state[IS.look] = t; const [x, y] = byStore(w, [BAY.foot[0], BAY.foot[1] + dy(t)]); out.push(look.frame(w, x, y, 0, 1 / 60, 30).pull); }
    return out;
  };
  const jump = (p: number[]): number => Math.max(...p.slice(1).map((v, k) => Math.abs(v - p[k])));
  it('goes all the way out and back for whoever is near', () => {
    const p = pulls(() => 0);
    expect(p[0]).toBeCloseTo(1, 1); expect(Math.max(...p)).toBeCloseTo(3, 1); expect(p[p.length - 1]).toBe(1);
  });
  it('eases for whoever walks into its reach or out of it half-way', () => {
    const steady = jump(pulls(() => 0)), half = T(BAY.look) / 2;
    const late = pulls((t) => (t < half ? -46 : -44)), gone = pulls((t) => (t < half ? -44 : -46));
    expect(Math.max(...late)).toBeGreaterThan(1.3);
    expect(jump(late)).toBeLessThan(steady * 1.5); expect(jump(gone)).toBeLessThan(steady * 1.5);
  });
});
