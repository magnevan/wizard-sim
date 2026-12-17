import { describe, expect, it } from 'vitest';
import { cliffLips, lipPlan } from '../src/lab/kit-lip';

const M = 1 / 0.6, L = 200;
// a lawn L u long at 2 m, its south edge (y = 20) a cliff face running west to east (the drop on its south)
const lawn = { h: 2, mat: 'meadow', polys: [[[[0, 0], [L, 0], [L, 20], [0, 20]]]] };
const cliff = { p: 'cliff.face', x: 0, y: 20, h: 2, pts: [[0, 20], [L, 20]] };
const scene = (extra: object[] = [], mat = 'meadow', face: object = {}) => ({ floors: [{ ...lawn, mat }], instances: [{ ...cliff, ...face }, ...extra] });
const lips = (sc: ReturnType<typeof scene>) => { const p = lipPlan(sc); return cliffLips(p.runs, p.ok, p.clear); };
/** The share of the edge (by 1 u slots) that has a lip standing out over it, and how far out it reaches at most (u). */
function cover(sc: ReturnType<typeof scene>) {
  const g = lips(sc).geos.get('0:0'), slots = new Set<number>();
  let out = 0;
  if (g) { const pos = g.getAttribute('position'); for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i) - 20; out = Math.max(out, z); if (z > 0.1) slots.add(Math.floor(pos.getX(i))); } }
  return { share: slots.size / L, out };
}

describe('a cliff lip', () => {
  it('rolls a lawn over its cliff edge onto a band of earth, in that lawn\'s floor', () => {
    const lip = lips(scene()), g = lip.geos.get('0:0')!;
    expect(g).toBeTruthy();
    const pos = g.getAttribute('position'), soil = g.getAttribute('aSoil');
    let out = 0, earth = 0, low = 0;
    for (let i = 0; i < pos.count; i++) { out = Math.max(out, pos.getZ(i) - 20); low = Math.min(low, pos.getY(i) / M - 2); if (soil.getX(i) > 0.99) earth++; }
    // over the edge (u, the drop's side), down the face below the turf (m), and earth on it
    expect(out).toBeGreaterThan(0.3 * M);
    expect(low).toBeLessThan(-0.5);
    expect(earth).toBeGreaterThan(0);
    expect(lip.tufts.length).toBeGreaterThan(20);
  });
  it('is broken: stretches of bare rock up to the grass between its lips', () => {
    const { share } = cover(scene());
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.8);
  });
  it('leaves a paved top, and a wall at hand, without one', () => {
    expect(lips(scene([], 'paving')).geos.size).toBe(0);
    expect(lips(scene([{ p: 'edge.wall', x: 0, y: 20, x2: L, y2: 20, h: 2 }])).geos.size).toBe(0);
  });
  it('dies to nothing where a wall cuts it', () => {
    for (const x of [30, 60, 90, 120, 150]) {
      const g = lips(scene([{ p: 'edge.wall', x, y: 20, x2: x, y2: 20, h: 2 }])).geos.get('0:0')!, pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - x) < 0.9) expect(pos.getZ(i) - 20).toBeLessThan(0.05);
    }
  });
  it('stops short of built stone out over the drop (a ramp beside the face)', () => {
    // a ramp 4 u wide whose near side runs 1 u out from the edge, the whole length of it
    const ramp = { p: 'connector.flight', x: L, y: 21, x2: L, y2: 25, dx: -1, dy: 0, len: L, h: 2 };
    expect(cover(scene()).out).toBeGreaterThan(0.6);
    expect(cover(scene([ramp])).out).toBeLessThan(0.5);
  });
  it('gives a low bank, and an inset face over a walked floor, less of it: mostly rock', () => {
    const tall = cover(scene([], 'meadow', { low: -6 })), low = cover(scene([], 'meadow', { low: 1 })), inset = cover(scene([], 'meadow', { low: -6, inset: 1 }));
    expect(low.share).toBeLessThan(tall.share * 0.6);
    expect(low.out).toBeLessThan(tall.out * 0.5);
    expect(inset.share).toBeLessThan(tall.share * 0.75);
    expect(inset.share).toBeGreaterThan(0.05);
  });
  it('stays within its triangle budget (coarse along the run)', () => {
    const lip = lips(scene());
    expect(lip.tris / (L * 0.6)).toBeLessThan(12);
  });
});
