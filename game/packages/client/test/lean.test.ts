import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { packLean, SegBatch } from '../src/view3d/fx/missile-core';
import { leanAt, leanShaders, leanTo, leaned, lies, OnHill, rise, slopeRound } from '../src/view3d/fx/lean';

const hill = (gx: number, gz: number) => (x: number, z: number): number => 3 + gx * x + gz * z;

describe('the slope an effect lies on', () => {
  test('is the ground\'s along a line, up and down, and round a spot', () => {
    expect(rise(hill(0.4, 0), 2, 1, 1, 0, 6)).toBeCloseTo(0.4);
    expect(rise(hill(0.4, 0), 2, 1, -1, 0, 6)).toBeCloseTo(-0.4);
    const [gx, gz] = slopeRound(hill(0.3, -0.5), 1, 2, 4);
    expect(gx).toBeCloseTo(0.3); expect(gz).toBeCloseTo(-0.5);
  });
  test('ends at a ledge and where there is no ground', () => {
    expect(rise((x) => (x > 2 ? 5 : 0), 0, 0, 1, 0, 6)).toBe(0);
    expect(rise((x) => (x > 2 ? NaN : 0.2 * x), 0, 0, 1, 0, 4)).toBeCloseTo(0.1);   // up 0.4 over the 2 u there are, of 4
  });
  test('takes a stair as a slope', () => {
    expect(rise((x) => Math.floor(x / 0.5 + 1e-6) * 0.25, 0, 0, 1, 0, 6)).toBeCloseTo(0.5);
  });
});

describe('leaning', () => {
  const h = hill(0.45, 0.2), lean = new THREE.Vector4(0.45, 0.2, 1, -2);
  test('lifts a level point onto the hillside, on the camera as in leanAt', () => {
    const cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 100);
    cam.position.set(4, 20, 15); cam.lookAt(1, 3, -2); cam.updateMatrixWorld();
    const y0 = h(1, -2);
    for (const [x, z] of [[1, -2], [5, 0], [-3, -6]]) {
      expect(y0 + leanAt(lean, x, z)).toBeCloseTo(h(x, z));
      const real = new THREE.Vector3(x, h(x, z), z).applyMatrix4(cam.matrixWorldInverse), flat = new THREE.Vector3(x, y0, z).applyMatrix4(leaned(cam, lean).matrixWorldInverse);
      expect(flat.distanceTo(real)).toBeLessThan(1e-4);
    }
  });
  test('reaches every shader of a group once, but not what lies on the ground by itself', () => {
    const mesh = (): THREE.Mesh => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: 'V', fragmentShader: 'F' }));
    const g = new THREE.Group(), a = mesh(), b = lies(mesh()); g.add(a, b);
    const on = new OnHill(g); leanShaders(g, { value: new THREE.Vector4() });
    const m = a.material as THREE.ShaderMaterial;
    expect(m.uniforms.uLean).toBe(on.lean);
    expect(m.vertexShader.match(/uniform vec4 uLean/g)).toHaveLength(1);
    expect((b.material as THREE.ShaderMaterial).vertexShader).toBe('V');
    on.lay(h, 1, -2, 3);
    expect(on.lean.value.x).toBeCloseTo(0.45); expect(on.lean.value.w).toBe(-2);
  });
  test('eases to a new slope, or takes it at once', () => {
    const l = new THREE.Vector4();
    leanTo(l, 0.4, 0, 1, 1, 1 / 60); expect(l.x).toBeGreaterThan(0); expect(l.x).toBeLessThan(0.2);
    leanTo(l, 0.4, 0, 1, 1); expect(l.x).toBeCloseTo(0.4);
  });
  test('lifts a hit\'s pieces as they are put, and only then', () => {
    const b = new SegBatch({ vert: '', frag: '', uniforms: {}, cap: 2, renderOrder: 0, name: 't' });
    const put = (): void => b.put(0, [3, 1, 0], [3, 1, 0], 1, 1, 0, 0, 0, 0, 0, 0);
    b.clear(); b.onHill({ head: [1, 1, 0], rg: [0.5, 1, 2] }, hill(0.45, 0.2), put); put(); b.end();
    const a = b.mesh.geometry.attributes.aA;
    expect(a.getY(0)).toBeCloseTo(1.9); expect(a.getY(4)).toBeCloseTo(1);
  });
  test('packs a slope into one float a shader can take apart', () => {
    for (const [x, y] of [[0, 0], [0.45, -0.7], [-2, 2]]) {
      const v = Math.fround(packLean({ x, y })), q = Math.floor(v / 2048);
      expect(q / 256 - 2).toBeCloseTo(x, 2); expect((v - q * 2048) / 256 - 2).toBeCloseTo(y, 2);
    }
  });
});
