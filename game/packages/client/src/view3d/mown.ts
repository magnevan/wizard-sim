/** The land's small plants (world/wild-plants.ts) where something stands for a while, put away and given back: each keeps its size. */
import * as THREE from 'three';

export class Mown {
  private cut: { size: THREE.BufferAttribute; i: number; was: [number, number] }[] = [];
  /** Every plant under `root` in the box between two corners on the ground. */
  take(root: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
    root.traverse((m) => {
      const g = m instanceof THREE.Mesh ? (m.geometry as THREE.BufferGeometry) : null, at = g?.getAttribute('aRoot') as THREE.BufferAttribute | undefined, size = g?.getAttribute('aFan') as THREE.BufferAttribute | undefined;
      if (!at || !size) return;
      let any = false;
      for (let i = 0; i < at.count; i++) if (size.getX(i) && at.getX(i) > a.x && at.getX(i) < b.x && at.getZ(i) > a.z && at.getZ(i) < b.z) { this.cut.push({ size, i, was: [size.getX(i), size.getY(i)] }); size.setXY(i, 0, 0); any = true; }
      if (any) size.needsUpdate = true;
    });
  }
  back(): void { for (const { size, i, was } of this.cut) { size.setXY(i, ...was); size.needsUpdate = true; } this.cut = []; }
}
