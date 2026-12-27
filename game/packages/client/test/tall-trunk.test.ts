import * as THREE from 'three';
import { expect, it } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';
import { tallTrunk, trunkPair } from '../src/world/tall-trunk';

/** Two old trees, one drawing each, as buildKit leaves them. */
function wood() {
  const kit = new THREE.Group(), g = new THREE.CylinderGeometry(1, 2, 20, 8), m = tallTrunk(new THREE.MeshStandardMaterial());
  const trees = [0, 12].map((x) => { const p = new THREE.Group(), t = new THREE.Mesh(g, m); t.castShadow = t.receiveShadow = true; p.position.x = x; p.add(t); kit.add(p); return p; });
  return { kit, m, trees };
}

it("an old wood's trunks are drawn as depth, then lit where that depth shows", () => {
  const { kit, m, trees } = wood(), { depth, lit } = trunkPair(m), batch = batchKit(kit);
  const of = (x: THREE.Material) => batch.meshes.find((o) => o.material === x) as THREE.BatchedMesh;
  expect(batch.meshes).toHaveLength(2);
  expect(of(depth).renderOrder).toBeLessThan(of(lit).renderOrder);
  expect([of(depth).castShadow, of(lit).castShadow]).toEqual([false, true]);
  expect([depth.colorWrite, lit.depthWrite, lit.depthFunc]).toEqual([false, false, THREE.EqualDepth]);
  batch.cut(trees[0], true);
  for (const x of [depth, lit]) expect([0, 1].map((i) => of(x).getVisibleAt(i))).toEqual([false, true]);
});

it('only the depth thins a trunk out', () => {
  const { m } = wood(), { depth, lit } = trunkPair(m);
  const glsl = (x: THREE.Material) => {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    x.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer); return sh;
  };
  expect(glsl(depth).fragmentShader).toContain('discard');
  expect(glsl(lit).fragmentShader).not.toContain('tkIn');
  expect(glsl(depth).vertexShader).toBe(glsl(lit).vertexShader);
});
