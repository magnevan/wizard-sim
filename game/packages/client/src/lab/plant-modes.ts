import * as THREE from 'three';

export interface PlantMode {
  name: string;
  stub?: boolean;
  apply(root: THREE.Object3D, cam: THREE.Camera): void;
  undo(root: THREE.Object3D): void;
}

/** All four vertices store the same centre. Preserve winding and ties. */
export function nearestIndices(index: ArrayLike<number>, depth: (vertex: number) => number): number[] {
  const cards = Array.from({ length: index.length / 6 }, (_, i) => ({ start: i * 6, z: depth(index[i * 6]) }));
  return cards.sort((a, b) => a.z - b.z).flatMap(({ start }) => Array.from({ length: 6 }, (_, i) => index[start + i]));
}

const cards: PlantMode = { name: 'cards', apply() {}, undo() {} };
// The fixed heading makes translation irrelevant. Depth writes select the same sample winner
// except for ties at overlapping alpha-to-coverage edges. Keep both buffers for live comparison.
const buffers = new WeakMap<THREE.BufferGeometry, { original: THREE.BufferAttribute; sorted: THREE.BufferAttribute }>();
const order = new WeakMap<THREE.Object3D, number>();
const foliage = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && o.userData.foliage) out.push(o); });
  return out;
};
const nearest: PlantMode = {
  name: 'nearest',
  apply(root, cam) {
    root.updateWorldMatrix(true, true);
    const forward = cam.getWorldDirection(new THREE.Vector3()), v = new THREE.Vector3();
    const meshes = foliage(root), centre = (o: THREE.Mesh) => {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return v.copy(o.geometry.boundingSphere!.center).applyMatrix4(o.matrixWorld).dot(forward);
    };
    // Whole meshes front to back too (renderOrder beats three's own sort), then the cards inside each.
    meshes.map(o => [o, centre(o)] as const).sort((a, b) => a[1] - b[1]).forEach(([o], i) => {
      if (!order.has(o)) order.set(o, o.renderOrder);
      o.renderOrder = i + 1;
      const g = o.geometry;
      if (!buffers.has(g)) {
        const original = g.index!;
        g.setIndex(nearestIndices(original.array, j => v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(o.matrixWorld).dot(forward)));
        buffers.set(g, { original, sorted: g.index! });
      }
      g.setIndex(buffers.get(g)!.sorted);
    });
  },
  undo(root) {
    for (const o of foliage(root)) { o.renderOrder = order.get(o) ?? o.renderOrder; o.geometry.setIndex(buffers.get(o.geometry)!.original); }
  },
};
export const modes = [cards, nearest, ...['sprite', 'hybrid'].map(name => ({ ...cards, name, stub: true }))] as PlantMode[];
