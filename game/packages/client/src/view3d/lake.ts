/**
 * The lake that brass arms hold open, drawn (sim lake.ts, landlord.ts): the water (lake-water.ts), the arms in their stands and the one on
 * the ground, and the bubbles where the Landlord climbs out. Read from the world each frame.
 */
import * as THREE from 'three';
import { ARM, LAKE, LORD, armNow, landlordNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { LakeWater } from './lake-water';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2;
/** An arm: u long, and from its axis to its outside; u that it lies over the ground in its stand on the shore. */
const TUBE = { long: 4.4, r: 0.4, up: 1.5 };
/** The arm in the square, tilted: how far over (rad), and s that takes. */
const TILT = { over: 0.95, ease: 0.12 };

export class LakeView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly water = new LakeWater();
  private readonly arms: THREE.Group[] = [];
  private readonly fallen: THREE.Group;
  /** The Landlord's own, in his hands. */
  private readonly carried: THREE.Group;
  private tilt = 0;
  constructor(private readonly parent: THREE.Object3D, private readonly through: THREE.Scene[]) {
    this.group.name = 'lake'; this.group.add(this.water.group);
    const brass = new THREE.MeshStandardMaterial({ color: 0xb98a34, metalness: 0.55, roughness: 0.42 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c130a, roughness: 1 }), stone = new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.95 }), oak = new THREE.MeshStandardMaterial({ color: 0x5e3d22, roughness: 0.85 });
    for (const m of [brass, dark, stone, oak]) moodLit(m);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; return o; };
    // its axis is y, the mouth that points up
    const tube = (): THREE.Group => {
      const g = new THREE.Group(), { long, r } = TUBE;
      g.add(mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.86, long, 20, 1, true), brass), mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, long * 0.98, 20, 1), dark));
      for (const y of [-long / 2, long / 2, -long * 0.32, long * 0.32]) g.add(mesh(new THREE.TorusGeometry(r * 0.88, 0.09, 8, 24).rotateX(Math.PI / 2), brass, y));
      return g;
    };
    const well = new THREE.Group(), foot = mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.3, 28), stone, 0.15), collar = mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.35, 24), brass, 0.45), wt = new THREE.Group();
    wt.name = 'turns'; wt.position.y = 0.55; { const t = tube(); t.position.y = TUBE.long / 2 - 0.5; wt.add(t); } well.add(foot, collar, wt);
    const shore = new THREE.Group(), st = new THREE.Group(); st.name = 'turns'; st.position.y = TUBE.up; { const t = tube(); t.rotation.x = Math.PI / 2; st.add(t); }
    shore.add(st); for (const x of [-0.62, 0.62]) { const leg = mesh(new THREE.BoxGeometry(0.2, 1.75, 0.4), oak, 0.85); leg.position.x = 0; leg.position.z = 0; const holder = new THREE.Group(); holder.position.x = x; holder.add(leg); st.add(holder); leg.position.y = -0.65; }
    this.arms[ARM.shore] = shore; this.arms[ARM.well] = well;
    this.fallen = new THREE.Group(); { const t = tube(); t.rotation.x = Math.PI / 2; t.position.y = TUBE.r; this.fallen.add(t); }
    this.carried = new THREE.Group(); { const t = tube(); t.rotation.x = Math.PI / 2; this.carried.add(t); }
    this.group.add(shore, well, this.fallen, this.carried);
  }

  hide(): void { if (!this.group.parent) return; this.group.removeFromParent(); this.through.length = 0; }

  /** `px`: how high the picture is. `bone`: one of a body's bones as it is drawn this frame. */
  sync(w: World, alpha: number, ground: Ground, exposure: number, px: number, bone: (i: number, name: string) => THREE.Object3D | null): void {
    if (this.group.parent !== this.parent) { this.parent.add(this.group); this.through.push(...this.water.through); }
    // (the floor is level, and the square lies on it)
    const floor = ground(LAKE.square.x, LAKE.square.y + 6).y;
    this.water.sync(w, alpha, ground, floor, exposure, px);
    for (const k of [ARM.shore, ARM.well]) {
      const a = armNow(w, k), o = this.arms[k];
      o.visible = a.there;
      if (!a.there) continue;
      o.position.copy(ground(a.x, a.y));
      if (k === ARM.well) o.position.y = floor;
      const turns = o.getObjectByName('turns')!;
      if (k === ARM.well) { this.tilt += ((a.held ? 1 : 0) - this.tilt) * TILT.ease; turns.rotation.set(this.tilt * TILT.over, Math.PI / 2 - a.a * TAU, 0, 'YXZ'); } else turns.rotation.y = Math.PI / 2 - a.a * TAU;
    }
    const lord = landlordNow(w);
    const has = lord?.armed || (lord?.does === LORD.grips && lord.round === 0) ? bone(lord.body, 'arm') : null;
    this.carried.visible = !!has;
    if (has) { has.getWorldPosition(this.carried.position); has.getWorldQuaternion(this.carried.quaternion); }
    this.fallen.visible = lord?.fallen !== undefined;
    if (lord?.fallen !== undefined) { const p = ground(LAKE.square.x, LAKE.square.y); this.fallen.position.set(p.x, floor, p.z); this.fallen.rotation.y = Math.PI / 2 - lord.fallen * TAU; }
  }
}
