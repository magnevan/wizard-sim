import { describe, expect, it } from 'vitest';
import { ARCH, archWall, isBridge, wetSpans } from '../src/world/kit-bridge';

// a bridge 24 u long along x and 10 wide, its corners cut, over a river from x = 4 to x = 20
const deck = [[0, 1], [0, 9], [1, 10], [12, 10], [23, 10], [24, 9], [24, 1], [23, 0], [12, 0], [1, 0]].flatMap(([x, y], i, all) => {
  const [p, q] = all[(i + 1) % all.length], n = Math.max(1, Math.round(Math.hypot(p - x, q - y))); return Array.from({ length: n }, (_, k) => [x + ((p - x) * k) / n, y + ((q - y) * k) / n]);
});
const wet = (x: number, y: number) => (x > 4 && x < 20 && (y < 0 || y > 10) ? -1.5 : null);

describe('a stone country bridge', () => {
  for (const [name, ring] of [['either way round', deck], ['the other way round', [...deck].reverse()]] as const) it(`has one stretch of wall on each side, over the water only, facing out (${name})`, () => {
    const s = wetSpans(ring, wet);
    expect(s.map((q) => [Math.min(q.a[0], q.b[0]), Math.max(q.a[0], q.b[0]), q.a[1], Math.round(q.out[1])]).sort((p, q) => p[2] - q[2])).toEqual([[4, 20, 0, -1], [4, 20, 10, 1]]);
  });
  it('cuts a stretch where the water under it changes height', () => {
    expect(wetSpans(deck, (x, y) => (wet(x, y) == null ? null : x > 12 ? -3 : -1.5))).toHaveLength(4);
  });
  it('gets whole arches, its foot below the water and out over it', () => {
    const g = archWall(wetSpans(deck, wet), 0)!, p = g.getAttribute('position'), uv = g.getAttribute('uv'), n = g.getAttribute('normal'), us = new Set<number>(), sill = (i: number) => n.getY(i) === 1;
    for (let i = 0; i < p.count; i++) { if (sill(i)) { expect(p.getY(i)).toBeCloseTo(-1.5 - ARCH.deep, 5); continue; } us.add(uv.getX(i)); if (uv.getY(i) === 0) { expect(p.getY(i)).toBeLessThan(-1.5); expect(p.getZ(i) > 5 ? p.getZ(i) - 10 : -p.getZ(i)).toBeCloseTo(ARCH.foot, 5); } }
    expect([...us].sort()).toEqual([0, 3]);
    // the triangles face the way their normals say (else the wall is unseen)
    for (let i = 0; i < p.count; i += 3) {
      const e = [1, 2].map((k) => [p.getX(i + k) - p.getX(i), p.getY(i + k) - p.getY(i), p.getZ(i + k) - p.getZ(i)]);
      expect(sill(i) ? e[0][2] * e[1][0] - e[0][0] * e[1][2] : (e[0][0] * e[1][1] - e[0][1] * e[1][0]) * n.getZ(i)).toBeGreaterThan(0);
    }
  });
  it('is a generated road bridge, not the opening\'s cobbles', () => {
    expect([isBridge({ id: 't-stone-bridge-1' }), isBridge({ id: 't-bridge' }), isBridge({ id: 't-bridge-2' })]).toEqual([true, false, false]);
  });
});
