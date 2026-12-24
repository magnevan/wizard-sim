/** The camera's look round at the harbor (view3d/harbor-look.ts): nobody's view may jump. */
import { describe, expect, it } from 'vitest';
import { BAY, IS, T, byStore, createWorld, lampAt } from '@wizard-sim/sim';
import { setSceneOrigin, simX, simY } from '../src/view3d/scene-map';
import opening from '../src/world/kit-opening.json';
import { HarborLook, roadLook } from '../src/view3d/harbor-look';

it('draws the lighthouse\'s crystal where the game counts it from', () => {
  const at = (opening as unknown as { instances: { src?: string; x: number; y: number }[] }).instances.find((i) => i.src === 'rock-crystal')!, w = createWorld(5, 1, { room: 'opening' });
  setSceneOrigin(w.def);
  expect([simX(at.x), simY(at.y)].map((v) => v.toFixed(2))).toEqual(lampAt(w).map((v) => v.toFixed(2)));
});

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

describe('the turn to the haul road as its ice breaks up', () => {
  const w = createWorld(5, 1, { room: 'opening', checkpoint: 'floes' });
  it('has both the road\'s foot and the wizard in the picture, from everywhere on the quay and the rock', () => {
    const out: string[] = [];
    for (const [x, y] of [[-3, 14], [-3, 30], [-3, 48], [14, 48], [-12, 55], [-20, 2], [-50, 53]]) {
      const r = roadLook(x, y, 30), up = [y + r.y + 3, -r.y], side = [Math.abs(x + r.x + 22), Math.abs(r.x)];   // the road's foot over the middle and the wizard under it; and both aside
      if (up[0] > 12 * r.pull || up[1] > 8.5 * r.pull || Math.max(...side) > 14 * r.pull) out.push(`${x},${y}: ${up.map(Math.round)} ${side.map(Math.round)} at ${r.pull.toFixed(1)}`);
    }
    expect(out).toEqual([]);
  });
  it('comes and goes without a jump, and leaves whoever is far away alone', () => {
    const film = (at: readonly [number, number]) => { const look = new HarborLook(); return Array.from({ length: T(8) }, (_, t) => { w.ice!.state[IS.road] = t + 1; return look.frame(w, ...byStore(w, at), 0, 1 / 60, 30); }); };
    const near = film([-3, 30]), far = film([200, 40]), d = near.slice(1).map((f, k) => Math.hypot(f.x - near[k].x, f.y - near[k].y));
    expect(Math.max(...near.map((f) => -f.y))).toBeGreaterThan(8); expect(Math.max(...d)).toBeLessThan(1);
    expect(near[near.length - 1].y).toBeCloseTo(0); expect(Math.max(...far.map((f) => f.pull))).toBe(1);
  });
});
