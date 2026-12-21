import { describe, expect, test } from 'vitest';
import { hangPlan, rasterMax, rootPlan, rootZs } from '../src/world/vine-hang';

const M = 1 / 0.6;
// a wall seen in a vine's frame: its face at z = 0 (or out, over a pier), a cornice band in the top 0.3 m standing `corn` m out
const wall = (corn: number, pier?: [number, number], pierOut = 0.5, ledge?: { at: number; out: number }) => (i: number, b: number, us: number[]) => {
  const u = us[i] / M;
  let z = b <= 0.3 ? corn : 0;
  if (pier && u >= pier[0] && u <= pier[1]) z = Math.max(z, pierOut);
  if (ledge && b >= ledge.at) z = Math.max(z, ledge.out);
  return z * M;
};
const plan = (f: ReturnType<typeof wall>, o: { mason?: boolean; was?: number; L?: number } = {}) => {
  const L = (o.L ?? 2.4) * M, us = Array.from({ length: 12 }, (_, i) => (i + 0.5) * (L / 12));
  return hangPlan(us, L / 12, (i, b) => f(i, b, us), { M, was: o.was ?? 2, drop: 6, mason: o.mason ?? true, reach: 1.4 });
};

describe('vine hang', () => {
  test('hangs just in front of the cornice, whole length, over the whole section', () => {
    const p = plan(wall(0.25));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.D / M).toBeCloseTo(0.31);
    expect(p.rest).toBe(2);
    expect(p.narrow).toBe(false);
  });
  test('keeps to its bay beside a buttress', () => {
    const p = plan(wall(0.25, [1.6, 2.4]));
    expect(p.ok && p.narrow).toBe(true);
    if (!p.ok) return;
    expect(p.span[0]).toBe(0);
    expect(p.span[1] / M).toBeCloseTo(1.6);
  });
  test('is left out over a pier with no bay beside it', () => {
    expect(plan(wall(0.25, [0, 2.4]))).toMatchObject({ ok: false, why: 'pier' });
  });
  test('is left out when the top stands further out than it may reach', () => {
    expect(plan(wall(1.5))).toMatchObject({ ok: false, why: 'clear' });
    expect(plan(wall(1.3)).ok).toBe(true);
  });
  test('stops above a lower ledge that stands out as far', () => {
    const p = plan(wall(0.25, undefined, 0, { at: 1.1, out: 0.4 }), { mason: false });   // (a cliff's rock)
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.rest).toBeCloseTo(0.95);
  });
});

describe('triangles seen along an axis', () => {
  test('the nearest face to the probe wins, and one past it is ignored', () => {
    // two vertical faces facing +z across u 0..2, y 0..2: at z = 0.5 and z = 3 (past cMax 2)
    const quad = (z: number) => [0, 0, z, 2, 0, z, 2, 2, z, 0, 0, z, 2, 2, z, 0, 2, z];
    const tris = [...quad(0.5), ...quad(3)];
    const out = rasterMax(tris, 4, 0, 1, 2, [1], [1], 2, 0);
    expect(out[0]).toBeCloseTo(0.5);
  });
  test('an edge-on triangle is not seen', () => {
    expect(rasterMax([0, 0, 0, 2, 0, 0, 2, 0, 2], 1, 0, 1, 2, [1], [0], 9, 0)[0]).toBe(0);
  });
});

describe('vine root', () => {
  test('sits on the coping in front of the balustrade', () => {
    const D = 0.4 * M, zs = rootZs(D, M, 0.8);
    // the coping's top at 0.1 m, the balustrade's foot standing up 0.25 m back from D
    const top = zs.map((z) => (z > D - 0.25 * M ? 0.1 * M : 1 * M));
    const r = rootPlan(top, zs, D, M, 0);
    expect(r.y / M).toBeCloseTo(0.1);
    expect((D - r.back) / M).toBeCloseTo(0.2);
  });
});
