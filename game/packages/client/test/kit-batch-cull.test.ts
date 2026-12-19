import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';

describe('kit batching: squares out of sight', () => {
  it('leaves out only meshes that neither the camera nor the sun\'s shadow box sees, and puts them back', () => {
    const scene = new THREE.Scene(), kit = new THREE.Group(), sun = new THREE.DirectionalLight();
    scene.matrixAutoUpdate = false;
    // one material each, so each box is a mesh of its own, over a wide map
    for (let x = -200; x <= 200; x += 20) for (let z = -200; z <= 200; z += 20) {
      const p = new THREE.Group(); p.position.set(x, 0, z); p.add(new THREE.Mesh(new THREE.BoxGeometry(2, 3, 2), new THREE.MeshStandardMaterial())); kit.add(p);
    }
    const b = batchKit(kit);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.camera.updateProjectionMatrix();
    sun.castShadow = true; sun.position.set(60, 60, 0); scene.add(sun, sun.target, b.group);
    const cam = new THREE.PerspectiveCamera(30, 1.6, 1, 300); cam.position.set(0, 60, 60); cam.lookAt(0, 0, 0);
    scene.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    const frustum = (c: THREE.Camera) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const shown = () => b.meshes.filter((m) => m.visible && m.parent!.visible);
    b.cull(cam, sun);
    const view = frustum(cam), cast = frustum(sun.shadow.camera), kept = new Set(shown());
    const seen = b.meshes.filter((m) => view.intersectsObject(m)), casting = b.meshes.filter((m) => cast.intersectsObject(m));
    expect(seen.length).toBeGreaterThan(0);
    expect(casting.some((m) => !view.intersectsObject(m))).toBe(true);
    expect([...seen, ...casting].filter((m) => !kept.has(m))).toEqual([]);
    expect(kept.size).toBeLessThan(b.meshes.length / 2);
    b.uncull();
    expect(shown().length).toBe(b.meshes.length);
  });
});
