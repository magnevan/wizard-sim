import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';
import { findSpinners, spinKit } from '../src/lab/kit-render';

/** A scene as the view hosts one: nothing above the pieces sets its matrix each frame. */
function host(): { scene: THREE.Scene; kit: THREE.Group } {
  const scene = new THREE.Scene(), kit = new THREE.Group();
  scene.matrixAutoUpdate = false;
  scene.add(kit);
  return { scene, kit };
}
const box = (mat: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);

describe('kit batching: parked pieces', () => {
  it('hides and freezes a piece the batches draw whole, freezes one with a part of its own but leaves it shown, and leaves a turning one live', () => {
    const { scene, kit } = host();
    const whole = new THREE.Group(), mixed = new THREE.Group(), turning = new THREE.Group(), ring = box(new THREE.MeshStandardMaterial({ transparent: true }));
    whole.position.set(4, 0, 0); whole.add(box(new THREE.MeshStandardMaterial()));
    mixed.position.set(8, 0, 0); mixed.add(box(new THREE.MeshStandardMaterial()), box(new THREE.MeshStandardMaterial({ transparent: true })));
    ring.name = 'spin-0'; turning.add(ring);
    kit.add(whole, mixed, turning);
    const b = batchKit(kit);
    scene.add(b.group);
    expect(b.stats.parked).toBe(1);
    expect(b.stats.frozen).toBe(1);
    expect(whole.visible).toBe(false);
    expect(whole.userData.frozen).toBe(true);
    expect(mixed.visible).toBe(true);
    expect(mixed.userData.frozen).toBe(true);
    expect(turning.userData.frozen).toBeUndefined();
    expect(kit.userData.frozen).toBe(true);
    // fade.ts cutting it: shown on its own, and parked again after
    b.cut(whole, true); expect(whole.visible).toBe(true);
    b.cut(whole, false); expect(whole.visible).toBe(false);
  });

  it('merges see-through shade marked as drawable in any order, keeping its draw order, so its plant is parked', () => {
    const { scene, kit } = host();
    const shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }); shade.userData.anyOrder = true;
    const flat = new THREE.PlaneGeometry(1, 1);   // shared, as a repeated model's is: still merged, not batched copy by copy
    for (let i = 0; i < 4; i++) {
      const plant = new THREE.Group(), patch = new THREE.Mesh(flat, shade);
      patch.renderOrder = 2; plant.position.set(2 + i, 0, 2); plant.add(box(new THREE.MeshStandardMaterial()), patch); kit.add(plant);
    }
    const b = batchKit(kit);
    scene.add(b.group);
    expect(b.stats.parked).toBe(4);
    const shades = b.group.children.filter((o) => (o as THREE.Mesh).material === shade);
    expect(shades.length).toBe(1);
    expect(shades[0].renderOrder).toBe(2);
  });

  it('a turning part still turns under the frozen kit', () => {
    const { scene, kit } = host();
    const piece = new THREE.Group(), ring = box(new THREE.MeshStandardMaterial());
    ring.name = 'spin-0'; ring.userData.rpm = 15; piece.position.set(4, 0, 0); piece.add(ring); kit.add(piece);
    findSpinners(piece);
    scene.add(batchKit(kit).group);
    spinKit(1);   // a quarter turn about y
    scene.updateMatrixWorld();
    const x = new THREE.Vector3(1, 0, 0).applyMatrix4(ring.matrixWorld);
    expect(x.x).toBeCloseTo(4); expect(x.z).toBeCloseTo(-1);
  });

  it("a frame's matrix update stops at a parked piece, until a parent really moves", () => {
    const { scene, kit } = host();
    const piece = new THREE.Group(), mesh = box(new THREE.MeshStandardMaterial());
    piece.position.set(4, 0, 0); piece.add(mesh); kit.add(piece);
    scene.add(batchKit(kit).group);
    let walked = 0;
    const real = mesh.updateMatrixWorld.bind(mesh);
    mesh.updateMatrixWorld = (f?: boolean) => { walked++; real(f); };
    for (let i = 0; i < 3; i++) scene.updateMatrixWorld();
    expect(walked).toBe(0);
    kit.position.set(0, 2, 0); kit.updateMatrix();
    scene.updateMatrixWorld();
    expect(walked).toBe(1);
    expect(new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld).toArray()).toEqual([4, 2, 0]);
    scene.updateMatrixWorld();
    expect(walked).toBe(1);
  });
});
