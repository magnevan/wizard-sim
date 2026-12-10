import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, type Building, type Pt, type Volume } from '../src/lab/building/model';
import { M, volumeGroup } from '../src/lab/building/mesh';

// 6 m by 3.6 m, 5 m tall, flat-topped
const box = (top = 5): Volume => ({ id: 'b', name: 'box', poly: [[0, 0], [5, 0], [5, 3], [0, 3]] as Pt[], base: 0, top, roof: { ...defaultRoof(), kind: 'flat' } });
const doc = (v: Volume): Building => ({ ...blank('t'), cell: 1.2, volumes: [v] });
const mats = () => ({ wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() });
const meshes = (g: THREE.Group) => g.children as THREE.Mesh[];

describe('building meshes', () => {
  it('gives every wall texture coordinates in metres: v is the height, u runs along the wall', () => {
    const v = box(), m = mats(), walls = meshes(volumeGroup(v, doc(v), m)).find((c) => c.material === m.wall)!;
    const pos = walls.geometry.getAttribute('position'), uv = walls.geometry.getAttribute('uv'), bad: string[] = [];
    expect(uv.count).toBe(pos.count);
    for (let i = 0; i < pos.count; i += 3) {
      // a triangle's edges are as long in texture coordinates (metres) as in the world (units over M)
      for (const [a, b] of [[i, i + 1], [i + 1, i + 2]]) {
        const world = Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b)) / M, tex = Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b));
        if (Math.abs(world - tex) > 1e-4) bad.push(`edge ${a}-${b}: ${world.toFixed(3)} m in the world, ${tex.toFixed(3)} in texture`);
      }
      // and up the wall is up the texture
      for (const [a, b] of [[i, i + 1], [i + 1, i + 2]]) {
        const dy = (pos.getY(a) - pos.getY(b)) / M, dv = uv.getY(a) - uv.getY(b);
        if (Math.abs(dy - dv) > 1e-4) bad.push(`edge ${a}-${b}: rises ${dy.toFixed(3)} m, v by ${dv.toFixed(3)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('dresses a low flat block (a landing, a step) all round, and a tall one only on top', () => {
    const count = (v: Volume) => { const m = mats(), g = meshes(volumeGroup(v, doc(v), m)); return { wall: g.filter((c) => c.material === m.wall).length, trim: g.filter((c) => c.material === m.trim).length }; };
    expect(count(box(0.6))).toEqual({ wall: 0, trim: 2 });
    expect(count(box(5))).toEqual({ wall: 1, trim: 1 });
  });
});
