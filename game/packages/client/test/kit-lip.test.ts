import { describe, expect, it } from 'vitest';
import { cliffLips, LIP_OVER, lipPlan } from '../src/world/kit-lip';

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
  it('leaves an inset face\'s rock bare where built stone runs just past it (a ledge between lawn and ramp)', () => {
    const near = { p: 'connector.flight', x: L, y: 21.6, x2: L, y2: 25, dx: -1, dy: 0, len: L, h: 2 };
    const far = { ...near, y: 23 };
    expect(lips(scene([near], 'meadow', { low: -6, inset: 1 })).geos.size).toBe(0);
    expect(lips(scene([far], 'meadow', { low: -6, inset: 1 })).geos.size).toBeGreaterThan(0);
    // a sea face keeps its lip short of the same stone
    expect(lips(scene([near], 'meadow', { low: -6 })).geos.size).toBeGreaterThan(0);
  });
  it('has no triangle that faces down near the lawn, or that has no area (slivers, collapsed ends)', () => {
    const scenes = [scene(), scene([], 'meadow', { low: 1 }), scene([], 'meadow', { low: -6, inset: 1 }),
      scene([{ p: 'connector.flight', x: L, y: 21, x2: L, y2: 25, dx: -1, dy: 0, len: L, h: 2 }]),
      scene([30, 75, 120, 160].map((x) => ({ p: 'edge.wall', x, y: 20, x2: x, y2: 20, h: 2 })))];
    for (const sc of scenes) for (const [, g] of lips(sc).geos) {
      const pos = g.getAttribute('position'), idx = g.index!.array;
      for (let i = 0; i < idx.length; i += 3) {
        const v = [0, 1, 2].map((j) => [pos.getX(idx[i + j]), pos.getY(idx[i + j]), pos.getZ(idx[i + j])]);
        const a = v[1].map((x, q) => x - v[0][q]), b = v[2].map((x, q) => x - v[0][q]);
        const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], area = Math.hypot(...n) / 2;
        expect(area).toBeGreaterThan(1e-4);
        // within 0.15 m of the lawn's plane (2 m), nothing may show its back to the sky
        if ((v[0][1] + v[1][1] + v[2][1]) / 3 > (2 - 0.15) * M) expect(n[1] / (2 * area)).toBeGreaterThan(-0.2);
      }
    }
  });
  it('drops a piece too short to be more than a clod, and lets every piece die away at its ends', () => {
    // walls every 2 u leave pieces too short to keep
    expect(lips(scene(Array.from({ length: 100 }, (_, k) => ({ p: 'edge.wall', x: k * 2, y: 20, x2: k * 2, y2: 20, h: 2 })))).geos.size).toBe(0);
    const g = lips(scene()).geos.get('0:0')!, pos = g.getAttribute('position');
    // a piece's first and last stations reach almost nothing out
    expect(pos.getZ(3) - 20).toBeLessThan(0.1);
    expect(pos.getZ(pos.count - 3) - 20).toBeLessThan(0.1);
  });
  it('stays within its triangle budget (coarse along the run)', () => {
    const lip = lips(scene());
    expect(lip.tris / (L * 0.6)).toBeLessThan(12);
  });
  it('rolls out along the whole edge in the green country, in turf alone, and still stops for a ramp', () => {
    const over = (extra: object[] = []) => { const p = lipPlan(scene(extra, 'meadow', { inset: 1, low: -2 })); return cliffLips(p.runs, p.ok, p.clear, LIP_OVER).geos.get('0:0')!; };
    const g = over(), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), slots = new Set<number>();
    for (let i = 0; i < pos.count; i++) if (pos.getZ(i) - 20 > 0.3) slots.add(Math.floor(pos.getX(i)));
    expect(slots.size / L).toBeGreaterThan(0.95);
    expect([...g.getAttribute('aSoil').array].every((v) => v <= 0)).toBe(true);   // (above 0 is earth)
    for (let i = 0; i < nor.count; i++) expect(nor.getY(i)).toBeGreaterThan(0.9);
    expect(Math.max(...g.index!.array)).toBeLessThan(pos.count);
    const held = over([{ p: 'connector.flight', x: 100, y: 20, x2: 106, y2: 20, dx: 0, dy: 1, len: 8, h: 2 }]).getAttribute('position');
    for (let i = 0; i < held.count; i++) if (held.getX(i) > 100.5 && held.getX(i) < 105.5) expect(held.getZ(i)).toBeLessThan(20.1);
  });
});
