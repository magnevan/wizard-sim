/**
 * The goblin with the lantern (sim garden.ts), drawn from w.garden alone. gardenBodyFx poses its body: one clip, `lug`, from
 * end to end. GardenView draws what it leaves: the brass that comes off, bouncing to rest where it stays, and the leaves it
 * throws up as it goes into the bushes. gardenGlance has the young guard look round at it as he runs.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GARDEN, T, gardenAt, gardenBody, gardenBrass, gardenSince, gardenTicks, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import type { BodyFx } from './fx/infusion';
import lanternUrl from '../../../../content/assets/garden/lantern.glb?url';

/** Its body as it runs; null for anybody else. */
export function gardenBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (gardenBody(w) !== i) return null;
  const n = gardenTicks(w);
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: 'lug', t: (n + alpha) / 60, props: n < T(GARDEN.trip) ? ['lantern', 'lantern-cap'] : ['lantern'] };
}

/** s into its run that the guard starts to look, that he looks for, and that his head takes to go round and back; and as far as it goes (radians). */
const LOOK = { from: 0.45, for: 2.1, ease: 0.28, most: 2.1 };
const ease = (u: number): number => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x); };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** How far body i looks round at it (radians, + to its right), over what it is doing. */
export function gardenGlance(w: World, i: number, alpha = 0): number {
  const n = gardenTicks(w), t = (n + alpha) / 60;
  if (n < 0 || t < LOOK.from) return 0;
  const b = w.bodies, g = gardenBody(w), off = (x: number, y: number) => wrap(Math.atan2(y - b.y[i], x - b.x[i]) - b.face[i] * Math.PI * 2);
  if (g < 0) return 0;
  // round the side the bushes are on, so his head never swings the other way about as it passes behind him
  const end = gardenAt(w.def, GARDEN.for), side = Math.sign(off(end.x, end.y)) || 1, to = off(b.x[g], b.y[g]);
  const far = Math.sign(to) === side ? Math.min(LOOK.most, Math.abs(to)) : Math.abs(to) < Math.PI / 2 ? 0 : LOOK.most;
  return side * far * ease((t - LOOK.from) / LOOK.ease) * (1 - ease((t - LOOK.from - LOOK.for + LOOK.ease) / LOOK.ease));
}

/** The brass over the lantern as cut (1 u tall), how high it falls from (u), how far it rolls on along the run (u), and how far over it lies (radians). */
const BRASS = 2.4, FROM = 1.9, ROLL = 1.5, LIES = 1.75;
/** Its fall: s it reaches the ground each time, and how high it bounces between (u). */
const BOUNCE = [[0.42, FROM], [0.72, 0.45], [0.9, 0.12]] as const;
/** The leaves thrown up: how many, and s they fly. */
const LEAVES = 26, FLY = 0.9;
const LEAF = [0x2f6b2c, 0x3f8436, 0x245524, 0x6a9a3a].map((h) => new THREE.Color(h));

/** The brass's height over the ground t s into its fall. */
function height(t: number): number {
  const [s0, h0] = BOUNCE[0];
  if (t < s0) return h0 * (1 - (t / s0) ** 2);
  for (let k = 1; k < BOUNCE.length; k++) if (t < BOUNCE[k][0]) { const a = BOUNCE[k - 1][0], u = (t - a) / (BOUNCE[k][0] - a); return BOUNCE[k][1] * 4 * u * (1 - u); }
  return 0;
}

export class GardenView {
  private group = tag(new THREE.Group(), 'bodies');
  private brass = new THREE.Group();
  private leaves: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  constructor(private parent: THREE.Object3D) {
    this.group.name = 'garden';
    this.group.add(this.brass);
    const leaf = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.2, 0), new THREE.Vector2(0, 0.08), new THREE.Vector2(0.2, 0), new THREE.Vector2(0, -0.08)]));
    this.leaves = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), LEAVES);
    for (let k = 0; k < LEAVES; k++) this.leaves.setColorAt(k, LEAF[k % LEAF.length]);
    this.leaves.frustumCulled = false;
    new GLTFLoader().loadAsync(lanternUrl).then((g) => {
      const cap = g.scene.getObjectByName('cap') as THREE.Mesh | undefined;
      if (!cap) return;
      cap.geometry.center();
      cap.position.set(0, 0, 0); cap.scale.setScalar(BRASS); cap.castShadow = cap.receiveShadow = true;
      this.brass.add(cap);
    }, (e) => console.warn('garden: the brass did not load', e));
  }

  /** Out of the scene while there is nothing of it to see. */
  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there. */
  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const at = gardenBrass(w), since = (gardenSince(w) + alpha) / 60;
    this.brass.visible = !!at;
    if (at) {
      const { dx, dy } = gardenAt(w.def, GARDEN.trip), on = ROLL * ease(since / 1.3), up = height(since);
      const p = ground(at[0] + dx * on, at[1] + dy * on), box = this.box();
      this.brass.position.set(p.x, p.y + box + up, p.z);
      // tumbling over the way it goes, and at rest on its side
      const over = LIES + (1 - ease(since / 1.1)) * -7;
      this.brass.quaternion.setFromAxisAngle(AXIS.set(dy, 0, -dx).normalize(), -over);
    }
    const t = (gardenTicks(w) + alpha) / 60 - GARDEN.dive - 0.15;
    if (gardenTicks(w) >= 0 && t > 0) this.throwLeaves(w, t, ground); else this.leaves.removeFromParent();
  }

  private r = 0;
  /** How high its middle is off the ground as it lies. */
  private box(): number {
    const cap = this.brass.children[0] as THREE.Mesh | undefined;
    if (!this.r && cap) { cap.geometry.computeBoundingBox(); const s = cap.geometry.boundingBox!.getSize(new THREE.Vector3()); this.r = (Math.max(s.x, s.z) / 2) * BRASS; }
    return this.r;
  }

  private throwLeaves(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const end = gardenAt(w.def, GARDEN.for - 0.12), p = ground(end.x, end.y);
    if (!this.leaves.parent) this.group.add(this.leaves);
    for (let k = 0; k < LEAVES; k++) {
      const a = k * 2.399, out = 1.1 + (k % 5) * 0.45, up = 3.4 + (k % 7) * 0.5, u = Math.min(t, FLY), size = 1 - ease((t - FLY * 0.6) / (FLY * 0.4));
      this.m.compose(AXIS.set(p.x + Math.cos(a) * (0.4 + out * u), p.y + 1 + up * u - 6 * u * u, p.z + Math.sin(a) * (0.4 + out * u)), this.q.setFromEuler(this.e.set(a + t * 9, k, t * 7 + k)), SCALE.setScalar(Math.max(1e-3, size)));
      this.leaves.setMatrixAt(k, this.m);
    }
    this.leaves.instanceMatrix.needsUpdate = true;
  }
}
const AXIS = new THREE.Vector3(), SCALE = new THREE.Vector3();
