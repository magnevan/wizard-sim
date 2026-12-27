import { afterEach, expect, test } from 'vitest';
import * as THREE from 'three';
import { SLACK, reliefAt, setRelief } from '../src/world/relief-map';
import { groundSheet, layOver } from '../src/view3d/ground-sheet';

afterEach(() => setRelief(null));

test('a pool of light lies over the drawn ground everywhere, and follows it to the next place', () => {
  const nx = 60, h = new Float32Array(nx * nx);
  for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.sin(i / 7) + 0.5 * Math.cos(j / 9);
  setRelief({ nx, ny: nx, x0: 0, y0: 0, cell: 0.5, h });
  const g = groundSheet(9), p = g.getAttribute('position');
  for (const at of [new THREE.Vector3(12, 3, 14), new THREE.Vector3(17, 0, 10)]) {
    layOver(g, at);
    for (let i = 0; i < p.count; i++) {
      const over = p.getY(i) + reliefAt(at.x, at.z) - reliefAt(at.x + p.getX(i), at.z + p.getZ(i));
      expect(over).toBeCloseTo(SLACK, 4);
    }
  }
});

test('on level ground it stays flat', () => {
  const g = groundSheet(13);
  layOver(g, new THREE.Vector3(5, 1, 5));
  expect(Math.max(...Array.from({ length: g.getAttribute('position').count }, (_, i) => Math.abs(g.getAttribute('position').getY(i))))).toBeLessThan(1e-6);
});
