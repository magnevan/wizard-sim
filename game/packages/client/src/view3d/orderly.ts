/**
 * The orderly of the drum room (sim orderly.ts): the infirmary's nurse, standing where the sim has her, with
 *   - her light: a soft green circle on the ground as far as she heals, fainter while it is dim, a dark one once it is out
 *   - a green line from her to a wizard she has just got up, and a ring where they stand
 * She is no body, so she is posed here (as townsfolk.ts poses the scenery people). All of it is read from w.drum.
 */
import * as THREE from 'three';
import { MAX_SEATS, ORDERLY, T, drumAt, nearestSeat, orderlyAt, orderlyLight, practiceDrum, speakingFor, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';

const LIGHT = 0x5fe08a, DARK = 0x14201a;
/** Heights (u) the line runs between. */
const FROM_Y = 2, TO_Y = 1.2;
/** How fast she turns (per s). */
const TURN = 8;

export class OrderlyView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private holder = tag(new THREE.Group(), 'bodies');
  private inst: Inst | null = null;
  private face = NaN;
  private last = 0;
  private disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private edge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private glow = new THREE.PointLight(LIGHT, 0, 9, 1.5);
  private lines: { beam: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>; ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> }[] = [];

  constructor(parent: THREE.Object3D) {
    const mat = (opacity: number) => new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true, opacity, depthWrite: false });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(ORDERLY.reach, 56).rotateX(-Math.PI / 2), mat(0.2));
    this.edge = new THREE.Mesh(new THREE.RingGeometry(ORDERLY.reach - 0.12, ORDERLY.reach, 72).rotateX(-Math.PI / 2), mat(0.8));
    this.disc.position.y = 0.05;
    this.edge.position.y = 0.06;
    this.glow.position.y = 1.2;
    this.holder.scale.setScalar(BODY_SCALE);
    this.group.add(this.disc, this.edge, this.glow, this.holder);
    for (let i = 0; i < MAX_SEATS; i++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.14).translate(0.5, 0, 0), mat(1));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 40).rotateX(-Math.PI / 2), mat(1));
      beam.visible = ring.visible = false;
      this.lines.push({ beam, ring });
      this.group.add(beam, ring);
    }
    this.parent = parent;
  }

  /** Out of the scene while nobody is near: a hidden group's matrices would still be updated every frame. */
  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `now` is the page's clock (ms). */
  sync(w: World, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const d = w.drum;
    this.group.visible = !!d;
    if (!d) return;
    this.glow.visible = practiceDrum(w); // as the drum's (view3d/drum.ts)
    const [ox, oy] = orderlyAt(w), [cx, cy] = drumAt(w), light = orderlyLight(w), lit = light > 0, k = 0.45 + 0.55 * light, t = now / 1000;
    this.group.position.copy(ground(ox, oy));
    this.disc.material.color.setHex(lit ? LIGHT : DARK);
    this.edge.material.color.setHex(lit ? LIGHT : DARK);
    this.disc.material.opacity = lit ? k * (0.18 + 0.03 * Math.sin(t * 2)) : 0.35;
    this.edge.material.opacity = lit ? 0.8 * k : 0.6;
    this.glow.intensity = 3 * light;

    const b = w.bodies;
    // she watches the drum, and looks to the nearest wizard while she speaks
    const to = speakingFor(w, 'orderly') >= 0 ? nearestSeat(w, ox, oy) : -1;
    let face = to >= 0 ? Math.atan2(b.y[to] - oy, b.x[to] - ox) : Math.atan2(cy - oy, cx - ox);
    this.lines.forEach(({ beam, ring }, i) => {
      const u = lit ? d.raiseT[i] / T(ORDERLY.pulse) : 0;
      beam.visible = ring.visible = u > 0;
      if (u <= 0) return;
      face = Math.atan2(b.y[i] - oy, b.x[i] - ox);
      const to = ground(b.x[i], b.y[i]).sub(this.group.position);
      ring.position.set(to.x, to.y + 0.1, to.z);
      ring.scale.setScalar(1 + 0.8 * (1 - u));
      to.y += TO_Y - FROM_Y;
      beam.position.set(0, FROM_Y, 0);
      beam.scale.x = to.length();
      beam.quaternion.setFromUnitVectors(X, to.normalize());
      beam.material.opacity = ring.material.opacity = Math.min(1, u * 2);
    });
    const by = 1 - Math.exp(-TURN * Math.min(0.1, Math.max(0, t - this.last)));
    this.last = t;
    this.face = Number.isNaN(this.face) ? face : this.face + Math.atan2(Math.sin(face - this.face), Math.cos(face - this.face)) * by;
    this.pose(t, this.face);
  }

  private pose(t: number, face: number): void {
    const m = model('nurse');
    if (!m) return;
    if (!this.inst) {
      this.inst = instance('nurse', m, litLook);
      this.inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.holder.add(this.inst.root);
    }
    const dur = m.meta.clips.look?.duration ?? 1;
    this.holder.updateMatrixWorld(true);
    pose(this.inst, m, { move: 'look', t: t % dur, face, flash: false });
  }
}

const X = new THREE.Vector3(1, 0, 0);
