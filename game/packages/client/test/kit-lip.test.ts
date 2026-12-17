import { describe, expect, it } from 'vitest';
import { cliffLips, lipPlan } from '../src/lab/kit-lip';

const M = 1 / 0.6;
// a lawn 20 u square at 2 m, its south edge (y = 20) a cliff face running west to east (the drop on its south)
const lawn = { h: 2, mat: 'meadow', polys: [[[[0, 0], [20, 0], [20, 20], [0, 20]]]] };
const cliff = { p: 'cliff.face', x: 0, y: 20, h: 2, pts: [[0, 20], [20, 20]] };
const scene = (extra: object[] = [], mat = 'meadow') => ({ floors: [{ ...lawn, mat }], instances: [cliff, ...extra] });

describe('a cliff lip', () => {
  it('rolls a lawn over its cliff edge onto a band of earth, in that lawn\'s floor', () => {
    const { runs, ok } = lipPlan(scene()), lip = cliffLips(runs, ok), g = lip.geos.get('0:0')!;
    expect(g).toBeTruthy();
    const pos = g.getAttribute('position'), soil = g.getAttribute('aSoil');
    let out = 0, earth = 0, low = 0;
    for (let i = 0; i < pos.count; i++) { out = Math.max(out, pos.getZ(i) - 20); low = Math.min(low, pos.getY(i) / M - 2); if (soil.getX(i) > 0.99) earth++; }
    // over the edge (u, the drop's side), down the face below the turf (m), and earth on it
    expect(out).toBeGreaterThan(0.3 * M);
    expect(low).toBeLessThan(-0.5);
    expect(earth).toBeGreaterThan(0);
    expect(lip.tufts.length).toBeGreaterThan(5);
  });
  it('leaves a paved top, and a wall at hand, without one', () => {
    let p = lipPlan(scene([], 'paving'));
    expect(cliffLips(p.runs, p.ok).geos.size).toBe(0);
    // a wall along the whole edge
    p = lipPlan(scene([{ p: 'edge.wall', x: 0, y: 20, x2: 20, y2: 20, h: 2 }]));
    expect(cliffLips(p.runs, p.ok).geos.size).toBe(0);
  });
  it('tapers to nothing where a wall cuts it', () => {
    const p = lipPlan(scene([{ p: 'edge.wall', x: 10, y: 20, x2: 10, y2: 20, h: 2 }])), lip = cliffLips(p.runs, p.ok), g = lip.geos.get('0:0')!;
    const pos = g.getAttribute('position');
    // nothing of it stands out over the edge within the wall's reach
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - 10) < 0.9) expect(pos.getZ(i) - 20).toBeLessThan(0.05);
  });
  it('gives a low bank a lip in scale with it', () => {
    const reach = (low: number) => {
      const p = lipPlan({ floors: [lawn], instances: [{ ...cliff, low }] }), g = cliffLips(p.runs, p.ok).geos.get('0:0')!, pos = g.getAttribute('position');
      let out = 0; for (let i = 0; i < pos.count; i++) out = Math.max(out, pos.getZ(i) - 20);
      return out / M;
    };
    expect(reach(1)).toBeLessThan(reach(-6) * 0.4);
    expect(reach(1)).toBeGreaterThan(0.03);
  });

  it('gives an inset face over a walked floor a shorter lip, so its rock still shows', () => {
    const reach = (inset: boolean) => {
      const p = lipPlan({ floors: [lawn], instances: [{ ...cliff, inset }] }), g = cliffLips(p.runs, p.ok).geos.get('0:0')!, pos = g.getAttribute('position');
      let out = 0; for (let i = 0; i < pos.count; i++) out = Math.max(out, pos.getZ(i) - 20);
      return out;
    };
    expect(reach(true)).toBeLessThan(reach(false) * 0.7);
    expect(reach(true)).toBeGreaterThan(0);
  });
});
