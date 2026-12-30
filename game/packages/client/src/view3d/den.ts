/**
 * The lake's beds, drawn: those afloat on the old den's pool with the reeds round it (sim den.ts), and the one that four goblins carry down
 * the road (sim trip.ts loadNow). Read from the world each frame.
 */
import * as THREE from 'three';
import bedUrl from '../../../../content/assets/lake/bed.glb?url';
import reedsUrl from '../../../../content/assets/lake/reeds.glb?url';
import { DEN, bedNow, bedOf, loadNow, markerOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { simX, simY } from './scene-map';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2;
/** u from the pool's middle that the picture's may be for any of it to be in it; and u the beds ride up and down. */
const SEEN = 60, BOB = 0.06;
/** How much deeper than its base a bed lies in the water, u. */
const SITS = 0.22;
/** u over the ground that the carried bed hangs, u it lies in the grass once set down, and s that takes. */
const CARRIED = 0.85, SUNK = 0.05, DOWN = 0.35;

export const denInView = (w: World, eye: THREE.Vector3): boolean => !!w.lake && ['oldden', 'bedbearers'].some((id) => { const m = markerOf(w.def, id); return !!m && Math.hypot(simX(eye.x) - m.x, simY(eye.z) - m.y) < SEEN; });
const bob = (w: World, k: number, alpha: number): number => BOB * Math.sin(((w.clock[0] + alpha) / 60) * 1.7 + k * 2.1);
/** u over the pool's water that body i stands, if it is on a bed. */
export function onBed(w: World, i: number, alpha: number): number | null { const k = bedOf(w, i); return k < 0 ? null : DEN.high - SITS + bob(w, k, alpha); }

export class DenView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly beds = Array.from({ length: DEN.beds }, () => new THREE.Group());
  private readonly load = new THREE.Group();
  /** Where the carried bed was last, and the tick they still had it. */
  private last: { x: number; y: number; a: number; at: number } | null = null;
  private reeds: THREE.InstancedMesh[] = [];
  /** The world whose reeds are laid. */
  private laid: World['def'] | null = null;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'old-den'; this.group.add(...this.beds, this.load);
    const load = async (url: string): Promise<THREE.Mesh[]> => { const { scene } = await modelLoader().loadAsync(url), all: THREE.Mesh[] = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o instanceof THREE.Mesh) { moodLit(o.material as THREE.Material); o.geometry.applyMatrix4(o.matrixWorld); all.push(o); } }); return all; };
    const put = (to: THREE.Object3D, all: THREE.Mesh[]): void => { for (const o of all) { const m = new THREE.Mesh(o.geometry as THREE.BufferGeometry, o.material as THREE.Material); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; to.add(m); } };
    const lost = (e: unknown): void => console.warn('a piece of the old den is missing', e);
    void load(bedUrl).then((all) => { for (const b of [...this.beds, this.load]) put(b, all); }).catch(lost);
    void load(reedsUrl).then((all) => { this.reeds = all.map((o) => { const m = new THREE.InstancedMesh(o.geometry as THREE.BufferGeometry, o.material as THREE.Material, 40); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; }); this.laid = null; }).catch(lost);
  }

  hide(): void { this.group.removeFromParent(); }

  /** `water`: the scene's height of the pool's water at a point. */
  sync(w: World, alpha: number, ground: Ground, water: (x: number, y: number) => number): void {
    if (this.group.parent !== this.parent) this.parent.add(this.group);
    this.beds.forEach((o, k) => {
      const d = bedNow(w, k);
      o.visible = !!d;
      if (!d) return;
      const g = ground(d.x, d.y), t = ((w.clock[0] + alpha) / 60) * 1.1 + k * 1.9;
      o.position.set(g.x, water(d.x, d.y) - SITS + bob(w, k, alpha), g.z); o.rotation.set(0.025 * Math.sin(t), Math.PI / 2 - d.a * TAU, 0.03 * Math.sin(t * 0.8 + 1), 'YXZ');
    });
    const m0 = markerOf(w.def, 'bedbearers'), now = loadNow(w, 'bedbearers');
    this.load.visible = !!m0;
    if (this.laid !== w.def) this.last = null;
    if (now) this.last = { ...now, at: w.clock[0] };
    if (m0) {
      // (a page that never saw them carry it finds it where they set out)
      const { x, y, a, at } = this.last ?? { x: m0.x, y: m0.y, a: 0, at: -1e9 }, g = ground(x, y), t = (w.clock[0] + alpha) / 60, fell = now ? 0 : Math.min(1, (t - at / 60) / DOWN), step = now ? 1 : 0;
      this.load.position.set(g.x, g.y + CARRIED * (1 - fell * fell) - SUNK * fell + step * 0.05 * Math.sin(t * 9), g.z);
      this.load.rotation.set(step * 0.02 * Math.sin(t * 4.5), Math.PI / 2 - a * TAU, step * 0.035 * Math.sin(t * 4.5 + 1), 'YXZ');
    }
    if (this.laid === w.def || !this.reeds.length) return;
    this.laid = w.def;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (; n < 40; n++) {
      const at = markerOf(w.def, `oldden-reeds-${n}`); if (!at) break;
      const g = ground(at.x, at.y), roll = Math.sin(n * 12.9898) * 43758.5453, r = roll - Math.floor(roll);
      p.copy(g); q.setFromAxisAngle(up, r * TAU); s.set(0.85 + 0.35 * r, 0.8 + 0.5 * ((r * 7.3) % 1), 0.85 + 0.35 * r);
      for (const o of this.reeds) o.setMatrixAt(n, m.compose(p, q, s));
    }
    for (const o of this.reeds) { o.count = n; o.instanceMatrix.needsUpdate = true; }
  }
}
