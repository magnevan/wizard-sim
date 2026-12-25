/**
 * What flies off a vine when a blade bites it: leaves, pink petals and pale splinters, and lengths of cane when it falls (vine-knots.ts).
 * One draw for the leaves and one for the wood, both out of the scene while nothing flies.
 */
import * as THREE from 'three';
import { tag } from '../census';

const LEAVES = 160, WOOD = 90;
/** u/s²; how long a piece lasts (s), the last `GO` of it shrinking away. */
const FALL = 22, LIFE = 1.7, GO = 0.5;
const GREENS = [0x3f7a22, 0x6fb332, 0x9ed04a], PETALS = [0xe25ab0, 0xf59ad2], PALE = [0xf0dca0, 0xd9b978], CANE = [0x5f9c2c, 0x86c23c];

interface Bit { p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Vector3; spin: THREE.Vector3; size: THREE.Vector3; age: number; floor: number; drag: number }

/** One pool of pieces, drawn as instances; a new piece takes the oldest one's place. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private bits: (Bit | null)[];
  private next = 0;
  private pose = new THREE.Object3D();

  constructor(geo: THREE.BufferGeometry, private n: number, private parent: THREE.Object3D) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color());
    tag(this.mesh, 'effects');
    this.bits = Array.from({ length: n }, () => null);
  }

  add(bit: Bit, color: number): void {
    this.bits[this.next] = bit;
    this.mesh.setColorAt(this.next, new THREE.Color(color));
    this.mesh.instanceColor!.needsUpdate = true;
    this.next = (this.next + 1) % this.n;
    if (!this.mesh.parent) this.parent.add(this.mesh);
  }

  step(dt: number): void {
    if (!this.mesh.parent) return;
    let any = false;
    const o = this.pose;
    for (let i = 0; i < this.n; i++) {
      const b = this.bits[i];
      if (b && (b.age += dt) > LIFE) this.bits[i] = null;
      if (!this.bits[i]) { o.scale.setScalar(0); o.position.setScalar(0); }
      else {
        any = true;
        const q = b!;
        q.v.y -= FALL * q.drag * dt;
        q.v.multiplyScalar(Math.max(0, 1 - (1 - q.drag) * 4 * dt));   // a leaf is slowed by the air, wood hardly
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < q.floor) { q.p.y = q.floor; q.v.set(q.v.x * 0.4, Math.abs(q.v.y) * 0.25 * q.drag, q.v.z * 0.4); q.spin.multiplyScalar(0.3); }
        q.turn.addScaledVector(q.spin, dt);
        o.position.copy(q.p); o.rotation.set(q.turn.x, q.turn.y, q.turn.z);
        o.scale.copy(q.size).multiplyScalar(Math.min(1, (LIFE - q.age) / GO));
      }
      o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!any) this.mesh.removeFromParent();
  }
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a), any = (xs: readonly number[]): number => xs[Math.floor(Math.random() * xs.length)];

/** A leaf: a pointed oval, folded a little along its middle. */
function leaf(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.5, 0.16, 0, 0, 0, 1, -0.5, 0.16, 0], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  return g;
}

export class Cuttings {
  private leaves: Pool;
  private wood: Pool;
  private last = 0;

  constructor(scene: THREE.Object3D) {
    this.leaves = new Pool(leaf(), LEAVES, scene);
    this.wood = new Pool(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), WOOD, scene);
  }

  /** A few leaves shaken off at `at` by a blow along (dx, dz), a unit, that cut nothing: no petals, no wood. */
  rustle(at: THREE.Vector3, floor: number, dx: number, dz: number): void {
    for (let k = 0; k < 11; k++) {
      const s = rnd(0.18, 0.28);
      this.leaves.add({
        p: new THREE.Vector3(at.x + rnd(-0.5, 0.5), at.y + rnd(-0.1, 0.5), at.z + rnd(-0.5, 0.5)), v: new THREE.Vector3(dx * rnd(0, 2) + rnd(-1.6, 1.6), rnd(5, 9), dz * rnd(0, 2) + rnd(-1.6, 1.6)),
        turn: new THREE.Vector3(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: new THREE.Vector3(rnd(-7, 7), rnd(-5, 5), rnd(-7, 7)), size: new THREE.Vector3(s, s, s), age: rnd(0, 0.2), floor: floor + 0.05, drag: 0.35,
      }, any(GREENS));
    }
  }

  /** Pink petals thrown up all round off a knot standing at `at`, which nothing cut. */
  puff(at: THREE.Vector3, floor: number): void {
    for (let k = 0; k < 18; k++) {
      const s = rnd(0.2, 0.32), a = rnd(0, 6.28), out = rnd(1.5, 5);
      this.leaves.add({
        p: new THREE.Vector3(at.x + Math.cos(a) * 0.6, at.y + rnd(0.9, 1.9), at.z + Math.sin(a) * 0.6), v: new THREE.Vector3(Math.cos(a) * out, rnd(6, 11), Math.sin(a) * out),
        turn: new THREE.Vector3(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: new THREE.Vector3(rnd(-7, 7), rnd(-5, 5), rnd(-7, 7)), size: new THREE.Vector3(s * 1.3, s, s), age: rnd(0, 0.2), floor: floor + 0.05, drag: 0.3,
      }, any(PETALS));
    }
  }

  /** A blow bites at `at`, thrown along (dx, dz), a unit; `felled`: it was the last. */
  burst(at: THREE.Vector3, floor: number, dx: number, dz: number, size: number, felled: boolean): void {
    const bit = (s: THREE.Vector3, up: number, out: number, drag: number): Bit => ({
      p: new THREE.Vector3(at.x + rnd(-0.4, 0.4) * size, at.y + rnd(-0.3, 0.4) * size, at.z + rnd(-0.4, 0.4) * size),
      v: new THREE.Vector3(dx * rnd(0, out) + rnd(-1, 1) * out * 0.6, rnd(0.45, 1) * up, dz * rnd(0, out) + rnd(-1, 1) * out * 0.6),
      turn: new THREE.Vector3(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: new THREE.Vector3(rnd(-9, 9), rnd(-6, 6), rnd(-9, 9)), size: s, age: rnd(0, 0.35), floor: floor + 0.05, drag,
    });
    const much = felled ? 2 : 1;
    for (let k = 0; k < 12 * much; k++) { const s = rnd(0.14, 0.24); this.leaves.add(bit(new THREE.Vector3(s, s, s), 9, 5, 0.45), any(GREENS)); }
    for (let k = 0; k < 6 * much; k++) { const s = rnd(0.12, 0.18); this.leaves.add(bit(new THREE.Vector3(s * 1.3, s, s), 8, 4, 0.4), any(PETALS)); }
    for (let k = 0; k < 8 * much; k++) this.wood.add(bit(new THREE.Vector3(0.06, rnd(0.2, 0.4), 0.06), 8, 6, 0.9), any(PALE));
    // the lengths of cane it cut out
    for (let k = 0; k < 3 * much; k++) { const s = size * rnd(0.14, 0.2); this.wood.add(bit(new THREE.Vector3(s, size * rnd(0.4, 0.65), s), 6, 4, 0.95), any(CANE)); }
  }

  /** Each frame, `now` in ms. */
  sync(now: number): void {
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    this.leaves.step(dt); this.wood.step(dt);
  }
}
