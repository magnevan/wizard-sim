/**
 * The fader's stand-ins for the loading screen (view3d/fade.ts warm): one for every program a cut piece will ask for,
 * so the first building or rail that thins compiles nothing in the middle of a walk.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Fader } from '../src/view3d/fade';

/** A 6 u block between the camera and the origin, in the given materials; with `vol`, a building's (its volumes fade). */
function block(mats: THREE.Material | THREE.Material[], z: number, vol: boolean) {
  const geo = new THREE.BoxGeometry(8, 6, 3).translate(0, 3, z);
  if (vol) for (const n of ['fadeVol', 'fadeKeep']) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1));
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  const obj = new THREE.Group().add(mesh);
  obj.updateMatrixWorld(true);
  return { obj, mesh, box: new THREE.Box3().setFromObject(obj) };
}
const attrs = (m: THREE.Mesh) => Object.keys(m.geometry.attributes).sort().join();
/** What three picks a program by, as far as a cut changes it: the mesh's attributes, the shader patch's key, the shadow's. */
const asks = (m: THREE.Mesh) => [m.material].flat().map((t) => `${attrs(m)}|${t.type}|${t.customProgramCacheKey()}|${m.customDepthMaterial?.customProgramCacheKey() ?? ''}`);

describe('fader stand-ins', () => {
  it('cover every program a cut asks for, and keep their materials when they leave', () => {
    const patched = new THREE.MeshStandardMaterial();
    patched.customProgramCacheKey = () => 'stone';
    const pieces = [block([new THREE.MeshStandardMaterial(), patched], 3, true), block(patched, 6, false)];
    const fader = new Fader(pieces), world = new THREE.Group();
    fader.warm(world); fader.warm(world);
    expect(world.children).toHaveLength(1);
    const standIns = world.children[0].children as THREE.Mesh[], warmed = new Set(standIns.flatMap(asks));
    let freed = 0;
    for (const w of standIns) (w.material as THREE.Material).addEventListener('dispose', () => freed++);

    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 500);
    cam.position.set(0, 35, 33); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    fader.update(cam, [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
    expect(fader.count).toBe(2);
    for (const p of pieces) for (const a of asks(p.mesh)) expect([...warmed]).toContain(a);

    fader.unwarm();
    expect(world.children).toHaveLength(0);
    expect(freed).toBe(0);
    fader.dispose();
    expect(freed).toBe(standIns.length);
  });

  it('are the same when a building is already being cut as the warm-up starts', () => {
    const piece = block(new THREE.MeshStandardMaterial(), 3, true);
    piece.obj.userData.fadeFloors = [{ vol: 0, y: 0, polys: [[[-4, 1], [4, 1], [4, 4], [-4, 4]]] }];
    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 500);
    cam.position.set(0, 35, 33); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    const keys = (cutFirst: boolean) => {
      const fader = new Fader([piece]), world = new THREE.Group();
      if (cutFirst) fader.update(cam, [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
      expect(fader.count).toBe(cutFirst ? 1 : 0);
      fader.warm(world);
      const out = (world.children[0].children as THREE.Mesh[]).flatMap(asks);
      fader.dispose();
      return out;
    };
    const plain = keys(false);
    expect(plain.some((k) => k.includes('fade-stub'))).toBe(true);
    expect(keys(true)).toEqual(plain);
  });
});
