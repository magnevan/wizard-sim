import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boards, footings, LOG, logs } from '../src/world/kit-planks';

const deck = [[10, 4], [40, 4], [40, 14], [10, 14]], turned = deck.map(([x, y]) => [y, x]);
const box = (g: THREE.BufferGeometry | null) => { g!.computeBoundingBox(); return g!.boundingBox!; };
/** How many of a mesh's faces look up, by area. */
const up = (g: THREE.BufferGeometry): number => {
  const p = g.getAttribute('position'), i = g.getIndex()!, [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; let s = 0;
  for (let k = 0; k < i.count; k += 3) { a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)).sub(a); c.fromBufferAttribute(p, i.getX(k + 2)).sub(a); s += Math.max(0, b.cross(c).y) / 2; }
  return s;
};

/** What a closed mesh holds (u³): less than nothing when it is inside out. */
const holds = (g: THREE.BufferGeometry): number => {
  const p = g.getAttribute('position'), i = g.getIndex()!, [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; let s = 0;
  for (let k = 0; k < i.count; k += 3) { a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)); c.fromBufferAttribute(p, i.getX(k + 2)); s += a.dot(b.cross(c)) / 6; }
  return s;
};

describe('a plank bridge', () => {
  it('is covered by its boards, seen from above, whichever way it lies', () => {
    for (const d of [deck, turned]) expect(up(boards(d, 2)!)).toBeGreaterThan(0.9 * 300);
  });
  it('has a log along either side, turned outside out, low enough to see over', () => {
    for (const d of [deck, turned]) {
      const g = logs(d, 2)!, b = box(g);
      expect(holds(g)).toBeGreaterThan(2 * 30 * Math.PI * LOG.r ** 2 * 0.75);
      expect(b.max.y).toBeLessThan(2 + 0.7);
      expect(b.max.y).toBeGreaterThan(2.3);
      for (let k = 0, p = g.getAttribute('position'); k < p.count; k++) { const w = d === deck ? p.getZ(k) : p.getX(k); expect(Math.min(Math.abs(w - 4), Math.abs(w - 14))).toBeLessThan(1); }
    }
  });
  it('lies at any angle, no wider or longer than its deck', () => {
    for (const a of [0.4, 1.2, 2.5]) {
      const [c, n] = [Math.cos(a), Math.sin(a)], d = deck.map(([x, y]) => [x * c - y * n, x * n + y * c]), g = boards(d, 2)!, p = g.getAttribute('position');
      expect(up(g)).toBeGreaterThan(0.9 * 300);
      for (let k = 0; k < p.count; k++) { const u = p.getX(k) * c + p.getZ(k) * n, v = p.getZ(k) * c - p.getX(k) * n; expect(u > 9.8 && u < 40.2 && v > 3.6 && v < 14.4).toBe(true); }
      expect(holds(logs(d, 2)!)).toBeGreaterThan(0);
    }
  });
  it('has stones at its four ends, none where the ground is taken', () => {
    const all = footings(deck, 1, () => true);
    expect(new Set(all.map((s) => `${s.x > 25} ${s.y > 9}`)).size).toBe(4);
    for (const s of all) expect(s.y < 4 || s.y > 14).toBe(true);
    expect(footings(deck, 1, (x) => x > 25).every((s) => s.x > 25)).toBe(true);
    expect(footings(deck, 1, (x, y) => y > 0 && y < 2.3).every((s) => s.y < 4)).toBe(true);
    expect(footings(deck, 1, (x) => x > 11 && x < 39).length).toBeLessThan(all.length / 2);   // (a way that runs past the ends)
  });
  it('leaves a deck that is no plain rectangle alone', () => {
    const bent = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];
    expect([boards(bent, 1), logs(bent, 1), footings(bent, 1, () => true).length]).toEqual([null, null, 0]);
  });
});
