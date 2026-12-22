/**
 * The practice drum, drawn in grey (sim drum.ts): the brass cylinder, four arms with a crossbar and two straw goblins
 * each, and the ring the straw sweeps. All of it is read from w.drum, so a rollback needs nothing undone:
 *   - the arms turn by the state's angle, carried back by the speed to where `alpha` is between two steps
 *   - a knocked goblin tips flat, a folded arm drops its end to the ground
 *   - the ring lights once it is loose, with a dashed blue circle round the floor the straw can't reach; the drum glows violet as cracks mount, shakes while it shudders, and a ring
 *     runs out from it as it bursts
 * Built the first time a drum world is drawn; eight goblins are two instanced meshes.
 */
import * as THREE from 'three';
import { DA, DRUM, DRUM_PHASE, DS, N_STRAW, STRAW_OUT, drumAt, practiceDrum, safeRadius, type World } from '@wizard-sim/sim';

/** Heights (u): the drum's top (chest high on a wizard 2.7 tall), the arms (over everyone's heads). */
const TOP = 1.5, ARM_Y = 3.3;
/** How far out the arms reach, and a folded arm's droop (rad). */
const REACH: number = DRUM.ring, DROOP = Math.atan2(ARM_Y - 0.4, REACH);
const BURST_S = 0.45;
const SAFE_COL = 0x4aa8ff, SAFE_DASHES = 28;

export class DrumView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private hub = new THREE.Group();
  private drum: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private arms: THREE.Group[] = [];
  private bodies: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private safe = new THREE.Group();
  private wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private glow = new THREE.PointLight(0x9a5cff, 0, 14, 1.5);
  /** Eased per arm (0 up, 1 folded) and per goblin (0 up, 1 knocked flat). */
  private fold = [0, 0, 0, 0];
  private flat = new Float64Array(N_STRAW);
  private last = 0;
  private bursts = 0;
  private burstAt = -9;
  private at = new THREE.Object3D();

  constructor(parent: THREE.Object3D) {
    const brass = new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 0.6, metalness: 0.3, emissive: 0x7a3cff, emissiveIntensity: 0 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x77726a, roughness: 0.9 });
    const straw = new THREE.MeshStandardMaterial({ color: 0xc9bd92, roughness: 1 });
    this.drum = new THREE.Mesh(new THREE.CylinderGeometry(DRUM.core, DRUM.core * 1.05, TOP, 20), brass);
    this.drum.position.y = TOP / 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, ARM_Y - TOP, 8), wood);
    post.position.y = (ARM_Y + TOP) / 2;
    this.glow.position.y = TOP + 0.6;
    this.group.add(this.drum, post, this.glow, this.hub);
    const beam = new THREE.BoxGeometry(REACH, 0.22, 0.22).translate(REACH / 2, 0, 0);
    const bar = new THREE.BoxGeometry(0.16, 0.16, DRUM.pairHalf * 2 + 0.4).translate(REACH, 0, 0);
    const rope = new THREE.CylinderGeometry(0.03, 0.03, ARM_Y - 1.45, 5);
    for (let a = 0; a < 4; a++) {
      const arm = new THREE.Group(), tilt = new THREE.Group();
      tilt.add(new THREE.Mesh(beam, wood), new THREE.Mesh(bar, wood));
      for (const side of [-1, 1]) {
        const r = new THREE.Mesh(rope, wood);
        r.position.set(REACH, -(ARM_Y - 1.45) / 2, side * DRUM.pairHalf);
        tilt.add(r);
      }
      tilt.position.y = ARM_Y;
      arm.add(tilt);
      this.arms.push(arm);
      this.hub.add(arm);
    }
    this.bodies = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.95, 7).translate(0, 0.65, 0), straw, N_STRAW);
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6).translate(0, 1.3, 0), straw, N_STRAW);
    this.bodies.frustumCulled = this.heads.frustumCulled = false;
    this.group.add(this.bodies, this.heads);
    const ground = (inner: number, outer: number, color: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      m.position.y = 0.04;
      this.group.add(m);
      return m;
    };
    // the band the straw can touch a wizard in
    const safe = safeRadius();
    this.ring = ground(safe, 2 * STRAW_OUT - safe, 0xffffff);
    // where the straw can't reach: a faint blue floor and a dashed edge, a little inside the danger
    const blue = (g: THREE.BufferGeometry, opacity: number, y: number) => {
      const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SAFE_COL, transparent: true, opacity, depthWrite: false }));
      m.position.y = y;
      this.safe.add(m);
    };
    const edge = safe - 0.2;
    blue(new THREE.RingGeometry(DRUM.core + 0.15, edge - 0.22, 72), 0.14, 0.045);
    for (let k = 0; k < SAFE_DASHES; k++) blue(new THREE.RingGeometry(edge - 0.22, edge, 4, 1, (k / SAFE_DASHES) * Math.PI * 2, (0.6 / SAFE_DASHES) * Math.PI * 2), 0.9, 0.05);
    this.group.add(this.safe);
    this.wave = ground(0.9, 1, 0xc9a0ff);
    this.parent = parent;
  }

  /** Out of the scene while nobody is near: a hidden group's matrices would still be updated every frame. */
  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const d = w.drum;
    this.group.visible = !!d;
    if (!d) return;
    this.glow.visible = practiceDrum(w); // no extra light in a world of several places: it would cost the whole map
    const st = d.state, phase = st[DS.phase], [cx, cy] = drumAt(w), t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.last)), ease = 1 - Math.exp(-dt * 14);
    this.last = t;
    this.group.position.copy(ground(cx, cy));
    const angle = d.arm[DA.angle] - d.arm[DA.speed] * (1 - alpha), done = phase === DRUM_PHASE.done;
    for (let a = 0; a < 4; a++) {
      this.fold[a] += ((done || d.foldT[a] > 0 ? 1 : 0) - this.fold[a]) * ease;
      const turn = (angle + a * 0.25) * Math.PI * 2;
      this.arms[a].rotation.y = -turn; // sim y is scene z
      this.arms[a].children[0].rotation.z = -DROOP * this.fold[a];
    }
    for (let k = 0; k < N_STRAW; k++) {
      const a = k >> 1, f = this.fold[a], turn = (angle + a * 0.25) * Math.PI * 2, c = Math.cos(turn), s = Math.sin(turn);
      this.flat[k] += ((done || d.foldT[a] > 0 || d.downT[k] > 0 ? 1 : 0) - this.flat[k]) * ease;
      const side = k & 1 ? DRUM.pairHalf : -DRUM.pairHalf, r = REACH * (1 - (1 - Math.cos(DROOP)) * f);
      this.at.position.set(c * r - s * side, 0, s * r + c * side);
      // knocked flat: tipped over its feet, away from the drum
      this.at.rotation.set(0, -turn, 0);
      this.at.rotateZ(-this.flat[k] * 1.45);
      this.at.updateMatrix();
      this.bodies.setMatrixAt(k, this.at.matrix);
      this.heads.setMatrixAt(k, this.at.matrix);
    }
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;

    const loose = phase === DRUM_PHASE.still || phase === DRUM_PHASE.wild || phase === DRUM_PHASE.brake;
    this.ring.material.color.setHex(loose ? 0xff7a3a : 0xffffff);
    this.ring.material.opacity = loose ? 0.3 + 0.06 * Math.sin(t * 6) : 0.07;
    this.safe.visible = loose;

    // violet: a little once it is loose, more with each crack; a fast pulse and a shake while it shudders
    const cracked = st[DS.need] ? Math.min(1, st[DS.cracks] / st[DS.need]) : 0;
    const shudder = st[DS.shudder] > 0;
    const violet = phase === DRUM_PHASE.done ? Math.max(0, 1 - st[DS.t] / 90) : loose ? 0.12 + 0.75 * cracked : 0;
    this.drum.material.emissiveIntensity = violet + (shudder ? 0.5 + 0.5 * Math.sin(t * 50) : 0);
    this.glow.intensity = 6 * violet + (shudder ? 8 : 0);
    this.drum.position.set(shudder ? Math.sin(t * 90) * 0.09 : 0, TOP / 2, shudder ? Math.cos(t * 77) * 0.09 : 0);
    this.drum.scale.setScalar(shudder ? 1 + 0.05 * Math.sin(t * 50) : 1);

    if (st[DS.bursts] > this.bursts) this.burstAt = t;
    this.bursts = st[DS.bursts];
    const u = (t - this.burstAt) / BURST_S;
    this.wave.visible = u >= 0 && u < 1;
    if (this.wave.visible) {
      this.wave.scale.setScalar(DRUM.core + (DRUM.burstR + 0.8 - DRUM.core) * u);
      this.wave.material.opacity = 0.9 * (1 - u);
      this.wave.position.y = 0.3;
    }
  }
}
