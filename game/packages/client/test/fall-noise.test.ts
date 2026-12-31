import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { fallMesh, hash12 } from '../src/world/kit-fall';

describe('the falls', () => {
  it("hash a cell as the shaders' library does", () => {
    const naive = (v: bigint): bigint => { const U = 0xffffffffn, st = (v * 747796405n + 2891336453n) & U, w = (((st >> ((st >> 28n) + 4n)) ^ st) * 277803737n) & U; return (w >> 22n) ^ w; };
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [255, 255], [37, 201]]) expect(hash12(x, y)).toBe(Number(naive((BigInt(x) + naive(BigInt(y))) & 0xffffffffn) >> 8n) / 16777216);
  });
  it('share the corners of a splash ball, and leave its shape alone', () => {
    const g = fallMesh([[0, 0], [8, 0]], 6, 0, { value: 0 }), balls = g.children.filter((c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh && !!c.geometry.attributes.aPuff);
    expect(balls.length).toBe(1);
    const geo = balls[0].geometry; expect(geo.index!.count).toBe(960); expect(geo.attributes.position.count).toBe(162);
  });
});
