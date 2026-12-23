/** A ravine's banks (kit-ravine.ts): rock that takes its room from the river, never from the lawn or from a bridge, the same on every build. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RAVINE, ravine, ravineStations, ravineTiles, type Bank } from '../src/world/kit-ravine';

const M = 1 / 0.6;
/** Two banks 26 u apart, 17 m and 15 m up, the water between them (each line has it on its right). */
const EAST: Bank = { pts: Array.from({ length: 31 }, (_, i) => [26, i * 2]), h: 6, low: -11 }, WEST: Bank = { pts: Array.from({ length: 31 }, (_, i) => [0, 60 - i * 2]), h: 4, low: -11 };
const points = (r: Float32Array[]) => r.flatMap((p) => Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]));
const segs = [EAST, WEST].flatMap((b) => b.pts.slice(1).map((q, i) => [...b.pts[i], ...q]));

describe('a ravine', () => {
  const r = ravine([EAST, WEST]), P = points(r.rock);

  it('leans out over the water as it drops, and leaves the river open', () => {
    for (const b of [EAST, WEST]) for (const s of ravineStations(b, segs)) {
      expect(s.foot).toBeGreaterThan(s.lip * 0.9);
      expect(Math.abs(s.out[0])).toBeGreaterThan(0.99);   // straight out over the water
      expect(Math.sign(s.out[0])).toBe(b === EAST ? -1 : 1);
    }
    const mid = P.filter(([x]) => Math.abs(x - 13) < (RAVINE.gap / 2) * 0.6);
    expect(mid).toEqual([]);
  });

  it('stands hardly above the lawn, and hardly on it', () => {
    expect(Math.max(...P.map(([, y]) => y))).toBeLessThan((6 + 0.6) * M);
    const onLawn = P.filter(([x, y]) => (x > 26 + 1.5 && y > 6 * M + 0.05) || (x < -1.5 && y > 4 * M + 0.05));
    expect(onLawn).toEqual([]);
  });

  it('is finite, and the same every time', () => {
    expect(P.flat().every(Number.isFinite)).toBe(true);
    expect(points(ravine([EAST, WEST]).rock)).toEqual(P);
    expect(r.boulders.length).toBeGreaterThan(20);
  });

  it('stops behind a bridge at its end', () => {
    const bridge = [-10, 60, 40, 60], out = points(ravine([EAST, WEST], [bridge]).rock);
    expect(Math.max(...out.map(([, , z]) => z))).toBeLessThanOrEqual(60 - RAVINE.behind + 1e-3);
  });

  it('comes in tiles that hold every triangle once, cooler with depth', () => {
    const tiles = ravineTiles(r.rock, 48, [6 * M, -11 * M], r.shade);
    expect(tiles.reduce((n, g) => n + g.getAttribute('position').count, 0)).toBe(P.length);
    for (const g of tiles) for (const v of g.getAttribute('aSoil').array as Float32Array) { expect(v).toBeLessThanOrEqual(0); expect(v).toBeGreaterThanOrEqual(-1); }
  });

  it('runs along the opening\'s river, at a fraction of the rock run\'s triangles', () => {
    const d = JSON.parse(readFileSync(new URL('../src/world/kit-opening.json', import.meta.url), 'utf8'));
    const banks = d.instances.filter((i: { ravine?: number }) => i.ravine) as Bank[];
    expect(banks.length).toBeGreaterThan(5);
    const tris = ravine(banks).rock.reduce((n, p) => n + p.length / 9, 0);
    expect(tris).toBeLessThan(40000);
  });
});
