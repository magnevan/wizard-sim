import { describe, expect, it } from 'vitest';
import { CUT, cutFace, cutStretches } from '../src/world/kit-cut';
import { RUT, rutLines } from '../src/world/kit-ground';

const yOf = (m: number) => m / 0.6;

describe('cutStretches (worked stone, code/2026-12-24-worked-stone)', () => {
  it('runs straight edges together', () => {
    expect(cutStretches([[0, 0], [-2, 0], [-4, 0], [-6, 0]])).toEqual([[[0, 0], [-6, 0]]]);
  });
  // the drop is on the line's right, y down the plan: going west, it is to the north
  it('squares the corner of high ground that sticks out into the drop', () => {
    expect(cutStretches([[0, 0], [-4, 0], [-5, 1], [-5, 5]])).toEqual([[[0, 0], [-5, 0]], [[-5, 0], [-5, 5]]]);
  });
  it('keeps the diagonal where the drop is cut into the high ground', () => {
    expect(cutStretches([[0, 0], [-4, 0], [-5, -1], [-5, -5]])).toHaveLength(3);
  });
  it('leaves a prow of two diagonals as it is, rather than drawing it out to a spike', () => {
    expect(cutStretches([[0, -6], [0, 0], [1, 1], [3, -1], [9, -1]]).flat().every(([, y]) => y <= 1)).toBe(true);
  });
  it('goes a block round a corner it ends on, at either end', () => {
    const end = cutStretches([[0, 0], [-4, 0], [-5, 1]]), start = cutStretches([[-4, 0], [-5, 1], [-5, 5]]);
    expect(end).toHaveLength(2); expect(end[1][0]).toEqual([-5, 0]); expect(end[1][1][1]).toBeGreaterThan(1);
    expect(start).toHaveLength(2); expect(start[0][1]).toEqual([-5, 0]); expect(start[0][0][0]).toBeGreaterThan(-4);
  });
});

describe('cutFace', () => {
  const pts = [[0, 0], [-12, 0]], face = (steps: boolean, free = () => true) => cutFace(pts, -8, { top: -5, steps }, yOf, free);
  const box = (g: ReturnType<typeof face>) => { g.computeBoundingBox(); return g.boundingBox!; };
  it('stands from its foot to its top, near enough to its line that nobody walks into it', () => {
    const b = box(face(false)), p = face(false).getAttribute('position');
    expect(b.max.y).toBeCloseTo(yOf(-5), 0);
    // (over the chips' height, nothing further out than a wizard's middle ever comes)
    for (let i = 0; i < p.count; i++) if (p.getY(i) > yOf(-8) + 0.3) expect(p.getZ(i)).toBeGreaterThan(-0.7);
    expect(CUT.out[1]).toBeLessThan(0.7);
  });
  it('sets steps before it only where the ground is free', () => {
    const plain = face(false).getAttribute('position').count;
    expect(face(true).getAttribute('position').count).toBeGreaterThan(plain);
    expect(face(true, () => false).getAttribute('position').count).toBe(plain);
  });
});

describe('rutLines', () => {
  it('lays two ruts a gauge apart and rounds the corner', () => {
    const [a, b] = rutLines([[0, 0], [20, 0], [20, 20]], RUT.gauge);
    expect(Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1])).toBeCloseTo(RUT.gauge);
    expect(Math.min(...[...a, ...b].map(([x, y]) => Math.hypot(x - 20, y)))).toBeGreaterThan(1);
  });
});
