/**
 * The lake that brass arms hold open, drawn (sim lake.ts, landlord.ts): the water (lake-water.ts), the arms in their stands and the one on
 * the ground, and the bubbles where the Landlord climbs out. Read from the world each frame.
 */
import * as THREE from 'three';
import armUrl from '../../../../content/assets/lake/arm.glb?url';
import standUrl from '../../../../content/assets/lake/stand.glb?url';
import { ARM, LORD, armNow, lakeX, lakeY, landlordNow, squareX, squareY, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { simX, simY } from './scene-map';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { LakeWater } from './lake-water';
import { PikeWater } from './pike-water';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2;
/** An arm: u long, and from its axis to its outside; u that it lies over the ground in its stand on the shore. */
const TUBE = { long: 4.4, r: 0.4, up: 1.5 };
/** The arm in the square, tilted: how far over (rad), and s that takes. */
const TILT = { over: 0.95, ease: 0.12 };

/** u from the lake's middle that the picture's may be for the water to be in it. */
const SEEN = 125;
export const lakeInView = (w: World, eye: THREE.Vector3): boolean => Math.hypot(simX(eye.x) - lakeX(w, 0), simY(eye.z) - lakeY(w, 0)) < SEEN;

export class LakeView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly water = new LakeWater();
  private readonly pike = new PikeWater();
  private readonly arms: THREE.Group[] = [];
  private readonly fallen: THREE.Group;
  /** The Landlord's own, in his hands. */
  private readonly carried: THREE.Group;
  private tilt = 0;
  constructor(private readonly parent: THREE.Object3D, private readonly through: THREE.Scene[]) {
    this.group.name = 'lake'; this.group.add(this.water.group, this.pike.mark); this.water.through[1].add(this.pike.spray);
    const brass = new THREE.MeshStandardMaterial({ color: 0xb98a34, metalness: 0.55, roughness: 0.42 }), stone = new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.95 });
    for (const m of [brass, stone]) moodLit(m);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; return o; };
    // (one brass arm, as often as it is drawn, its length along z; it and the stand come as they load)
    const tubes: THREE.Group[] = [], tube = (): THREE.Group => { const g = new THREE.Group(); tubes.push(g); return g; };
    const well = new THREE.Group(), foot = mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.3, 28), stone, 0.15), collar = mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.35, 24), brass, 0.45), wt = new THREE.Group();
    wt.name = 'turns'; wt.position.y = 0.55; { const t = tube(); t.rotation.x = Math.PI / 2; t.position.y = TUBE.long / 2 - 0.5; wt.add(t); } well.add(foot, collar, wt);
    const shore = new THREE.Group(), st = new THREE.Group(); st.name = 'turns'; { const t = tube(); t.position.y = TUBE.up; st.add(t); } shore.add(st);
    const load = async (url: string): Promise<THREE.Mesh[]> => { const { scene } = await modelLoader().loadAsync(url), all: THREE.Mesh[] = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o instanceof THREE.Mesh) { moodLit(o.material as THREE.Material); all.push(o); } }); return all; };
    const put = (to: THREE.Object3D, o: THREE.Mesh): void => { to.add(mesh(o.geometry as THREE.BufferGeometry, o.material as THREE.Material)); };
    void Promise.all([load(armUrl), load(standUrl)]).then(([arm, stand]) => {
      for (const t of tubes) for (const o of arm) put(t, o);
      // (its foot stays, and the cradle turns with the arm)
      for (const o of stand) put(o.name === 'foot' ? shore : st, o);
    }).catch((e) => console.warn('no arm of the lake to draw', e));
    this.arms[ARM.shore] = shore; this.arms[ARM.well] = well;
    this.fallen = new THREE.Group(); { const t = tube(); t.position.y = TUBE.r; this.fallen.add(t); }
    this.carried = tube();
    this.group.add(shore, well, this.fallen, this.carried);
  }

  hide(): void { if (!this.group.parent) return; this.group.removeFromParent(); this.through.length = 0; }

  /** `px`: how high the picture is. `bone`: one of a body's bones as it is drawn this frame. */
  sync(w: World, alpha: number, ground: Ground, exposure: number, px: number, bone: (i: number, name: string) => THREE.Object3D | null): void {
    if (this.group.parent !== this.parent) { this.parent.add(this.group); this.through.push(...this.water.through); }
    // (the floor is level, and the square lies on it)
    const floor = ground(squareX(w), squareY(w) + 6).y;
    this.water.sync(w, alpha, ground, floor, exposure, px);
    this.pike.sync(w, alpha, ground, floor, exposure, px);
    for (const k of [ARM.shore, ARM.well]) {
      const a = armNow(w, k), o = this.arms[k];
      o.visible = a.there;
      if (!a.there) continue;
      o.position.copy(ground(a.x, a.y));
      if (k === ARM.well) o.position.y = floor;
      const turns = o.getObjectByName('turns')!;
      if (k === ARM.well) { this.tilt += ((a.held ? 1 : 0) - this.tilt) * TILT.ease; turns.rotation.set(this.tilt * TILT.over, Math.PI / 2 - a.a * TAU, 0, 'YXZ'); } else turns.rotation.y = Math.PI / 2 - a.a * TAU;
    }
    const lord = landlordNow(w), tears = lord?.does === LORD.grips && lord.round === 0;
    // (the one he tears out of the ground is in his hands from the start of it)
    this.arms[ARM.well].getObjectByName('turns')!.visible = !tears;
    const has = lord?.armed || tears ? bone(lord.body, 'arm') : null;
    this.carried.visible = !!has;
    if (has) { has.getWorldPosition(this.carried.position); has.getWorldQuaternion(this.carried.quaternion); }
    this.fallen.visible = lord?.fallen !== undefined;
    if (lord?.fallen !== undefined) { const p = ground(squareX(w), squareY(w)); this.fallen.position.set(p.x, floor, p.z); this.fallen.rotation.y = Math.PI / 2 - lord.fallen * TAU; }
  }
}
