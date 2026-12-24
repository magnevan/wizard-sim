import { describe, expect, it } from 'vitest';
import { CUT, cutFace, cutStretches } from '../src/world/kit-cut';
import { RUT, rutLines } from '../src/world/kit-ground';

const yOf = (m: number) => m / 0.6;

describe('cutStretches (worked stone, code/2026-12-24-worked-stone)', () => {
  it('runs straight edges together', () => {
    expect(cutStretches([[0, 0], [-2, 0], [-4, 0], [-6, 0]])).toEqual([[[0, 0], [-6, 0]]]);
  });
  // the drop is on the line's right, y down the plan: going west, it is to the north
  it('squares the corner of high ground that sticks out, but only where nobody walks', () => {
    const pts = [[0, 0], [-4, 0], [-5, 1], [-5, 5]];
    expect(cutStretches(pts, true)).toEqual([[[0, 0], [-5, 0]], [[-5, 0], [-5, 5]]]);
    expect(cutStretches(pts)).toHaveLength(3);
  });
  it('keeps the diagonal where the drop is cut into the high ground', () => {
    expect(cutStretches([[0, 0], [-4, 0], [-5, -1], [-5, -5]], true)).toHaveLength(3);
  });
  it('squares both corners of a narrow spur', () => {
    expect(cutStretches([[10, 0], [0, 0], [-1, 1], [-1, 3], [0, 4], [10, 4]], true)).toEqual([[[10, 0], [-1, 0]], [[-1, 0], [-1, 4]], [[-1, 4], [10, 4]]]);
  });
  it('leaves a prow of two diagonals as it is, rather than drawing it out to a spike', () => {
    expect(cutStretches([[0, -6], [0, 0], [1, 1], [3, -1], [9, -1]], true).flat().every(([, y]) => y <= 1)).toBe(true);
  });
  it('goes on round a corner it ends on, at either end', () => {
    const end = cutStretches([[0, 0], [-4, 0], [-5, 1]]), start = cutStretches([[-4, 0], [-5, 1], [-5, 5]]);
    expect(end[2]).toEqual([[-5, 1], [-5, 1 + CUT.round]]);
    expect(start[0]).toEqual([[-4 + CUT.round, 0], [-4, 0]]);
  });
  it('closes a ring', () => {
    const runs = cutStretches([[0, 0], [0, 6], [6, 6], [6, 0], [0, 0]]);
    expect(runs[0][0]).toEqual(runs[runs.length - 1][1]);
    expect(runs).toHaveLength(5);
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
  it('keeps a corner clear of a wizard walking along the grid\'s diagonal', () => {
    const line = [[0, 0], [-6, 0], [-7, 1], [-7, 7]], p = cutFace(line, -8, { top: -5, steps: false }, yOf).getAttribute('position');
    // (how far a point lies beyond the diagonal, on the drop's side)
    for (let i = 0; i < p.count; i++) if (p.getY(i) > yOf(-8) + 0.3) expect((-6 - p.getX(i) - p.getZ(i)) / Math.SQRT2).toBeLessThan(0.7);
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
