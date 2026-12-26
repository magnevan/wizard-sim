/**
 * Spells3D.dispose() frees every geometry, material and texture its effects made (#145): a host that builds and drops
 * Spells3D instances (the help panel's preview) mustn't leave their GPU resources behind. What two instances share is
 * module-wide (the painted sheets, the beams' strip) and stays. why: code/2026-12-14-effects-free-what-they-make
 */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Spells3D } from '../src/view3d/spells3d';

type Res = THREE.BufferGeometry | THREE.Material | THREE.Texture;

/** Every resource in the instance's scenes, by a readable place: the meshes' path of names and its kind. */
async function resources(): Promise<{ s: Spells3D; res: Map<Res, string> }> {
  const s = new Spells3D(new THREE.Scene(), () => 0);
  await s.load();
  const res = new Map<Res, string>();
  for (const root of [s.stage.scene, s.stage.distort, s.lightRoot]) root.traverse((o) => {
    const path: string[] = [];
    for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) path.unshift(p.name || p.type);
    const at = path.join('/'), m = o as THREE.Mesh;
    if (m.geometry) res.set(m.geometry, `geometry ${at}`);
    for (const mat of m.material ? [m.material].flat() : []) {
      res.set(mat, `material ${at}`);
      const maps = [(mat as THREE.MeshBasicMaterial).map, ...Object.values((mat as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u.value)];
      for (const t of maps) if ((t as THREE.Texture)?.isTexture) res.set(t as THREE.Texture, `texture ${at}`);
    }
  });
  return { s, res };
}

describe('Spells3D.dispose', () => {
  test('frees what each effect made', async () => {
    const a = await resources(), b = await resources();
    const own = [...a.res].filter(([r]) => !b.res.has(r));
    const freed = new Set<Res>();
    // (a render target's texture goes with its target)
    for (const [r] of own) ((r as THREE.Texture).renderTarget ?? r).addEventListener('dispose', () => freed.add(r));
    a.s.dispose();
    const left = new Map<string, number>();
    for (const [r, at] of own) if (!freed.has(r)) left.set(at, (left.get(at) ?? 0) + 1);
    expect([...left].map(([at, n]) => `${n} × ${at}`)).toEqual([]);
    b.s.dispose();
  });
});
