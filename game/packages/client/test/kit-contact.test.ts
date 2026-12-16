import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { clearFeet, contactFilm, footOf, hull } from '../src/lab/kit-contact';

const M = 1 / 0.6;
// a thing standing on the floor at `floor` m: a 1 m box (world units) with a 2 m one on top, its foot the lower box
const thing = (floor: number, x = 0) => {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1 * M, 0.5 * M, 1 * M), mat); base.position.y = 0.25 * M;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2 * M, 0.5 * M, 2 * M), mat); top.position.y = 0.75 * M;
  g.add(base, top); g.position.set(x * M, floor * M, 0);
  return g;
};

describe('contact at the foot', () => {
  test('hull keeps the outline and drops the inside', () => {
    expect(hull([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]])).toHaveLength(4);
  });
  test("a thing's foot is its lowest part, not its widest", () => {
    clearFeet();
    const f = footOf(thing(2, 5), 2, 'box')!;
    expect(f.h).toBeCloseTo(2, 3);
    const xs = f.pts.map((p) => p[0]), zs = f.pts.map((p) => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(4.5, 2); expect(Math.max(...xs)).toBeCloseTo(5.5, 2);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(1, 2);
  });
  test('a thing off its floor gets no foot', () => {
    clearFeet();
    expect(footOf(thing(3), 2, 'box')).toBeNull();
  });
  test('the film rings each foot, dark against it and clear at its edge', () => {
    clearFeet();
    const { mesh } = contactFilm([footOf(thing(0), 0, 'box')!, footOf(thing(0, 4), 0, 'box')!]);
    expect(mesh).not.toBeNull();
    const col = mesh!.geometry.getAttribute('color') as THREE.BufferAttribute;
    const a = Array.from({ length: col.count }, (_, i) => col.getW(i));
    expect(Math.max(...a)).toBeGreaterThan(0.3); expect(Math.min(...a)).toBe(0);
  });
});
