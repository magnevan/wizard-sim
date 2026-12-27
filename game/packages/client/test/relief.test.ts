/** The bent ground (world/relief.ts): a floor cut into finer pieces still covers what it covered, with no corner left in the middle of a neighbour's edge (a crack once it bends). */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cutUp } from '../src/world/relief';
import { reliefAt } from '../src/world/relief-map';

describe('the bent ground', () => {
  const shape = new THREE.Shape([[0, 0], [70, 0], [70, 22], [31, 22], [31, 48], [0, 40]].map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path([[10, 8], [10, 17], [23, 15], [20, 8]].map(([x, y]) => new THREE.Vector2(x, y))));
  const before = new THREE.ShapeGeometry(shape), after = cutUp(before);
  const area = (g: THREE.BufferGeometry): number => {
    const p = g.getAttribute('position'), t = g.index!.array; let a = 0;
    for (let k = 0; k < t.length; k += 3) a += ((p.getX(t[k + 1]) - p.getX(t[k])) * (p.getY(t[k + 2]) - p.getY(t[k])) - (p.getX(t[k + 2]) - p.getX(t[k])) * (p.getY(t[k + 1]) - p.getY(t[k]))) / 2;
    return a;
  };
  it('is level where no land has settled', () => expect(reliefAt(3, 4)).toBe(0));
  it('covers the same ground, the same way up', () => {
    expect(after.index!.count).toBeGreaterThan(before.index!.count);
    expect(area(after)).toBeCloseTo(area(before), 2);
  });
  it('leaves no corner in the middle of an edge', () => {
    const edges = new Map<string, number>(), t = after.index!.array, p = after.getAttribute('position');
    for (let k = 0; k < t.length; k += 3) for (const [a, b] of [[t[k], t[k + 1]], [t[k + 1], t[k + 2]], [t[k + 2], t[k]]]) { const e = `${Math.min(a, b)},${Math.max(a, b)}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
    let rim = 0; for (const [e, n] of edges) { expect(n).toBeLessThanOrEqual(2); if (n === 1) { const [a, b] = e.split(',').map(Number); rim += Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b)); } }
    // the edges with one side only are the outline itself, and nothing inside it
    const outline = [shape, ...shape.holes].reduce((s, c) => s + c.getPoints().reduce((l, q, i, all) => l + q.distanceTo(all[(i + 1) % all.length]), 0), 0);
    expect(rim).toBeCloseTo(outline, 1);
  });
});
