import { expect, it } from 'vitest';
import * as THREE from 'three';
import { FluidFlame, type Ground } from '../src/view3d/fx/fluid';

/** A renderer that draws nothing: only where the box stands is asked for. */
const blind = new Proxy({}, { get: (_, k) => (k === 'domElement' ? { width: 1, height: 1 } : k === 'getClearColor' ? (c: THREE.Color) => c : () => 0) }) as THREE.WebGLRenderer;
const at = (x: number): Ground => ({ at: () => 1, x, z: 0, emits: [], cell: 0.18 });
const boxX = (f: FluidFlame): number => (f as unknown as { box: THREE.Vector3 }).box.x;

it('an aura\'s box is with a wearer who blinked at once, and glides after one who walks', () => {
  const f = new FluidFlame(), step = (x: number): number => { f.step(blind, 1 / 60, null, null, [], 0, 'fire', at(x)); return boxX(f); };
  const start = step(0);
  expect(step(0.2) - start).toBeLessThan(0.1);
  expect(step(10) - start).toBeCloseTo(10);
  f.dispose();
});
