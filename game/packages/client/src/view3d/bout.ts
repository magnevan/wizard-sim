/**
 * The sergeant's bout, drawn in grey (sim bout.ts): she is the brute's figure and maul (bodies.ts), posed from her
 * phase (art/enemy-attacks.ts); this adds what has to read from the game camera:
 *   - the swing's reach on the ground, filling while the maul is up and flashing as it swings
 *   - a thrust's line, filling until it goes, brighter once a hop beats it
 *   - the opening: a gold ring where the maul's head lies
 *   - a ring as a Heavy rocks her, a short grey one as a blow glances off
 *   - on one knee: the figure sinks and leans (there is no kneel clip)
 * All of it is read from w.bout, so a rollback needs nothing undone.
 */
import * as THREE from 'three';
import { BOUT, BOUT_PHASE, BS, T, hopNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

const REACH_COL = 0xff5a2a, OPEN_COL = 0xffd23a;
/** u in front of her that the maul's head comes down. */
const HEAD = 1.9;
/** u she sinks on one knee, the radians she leans, and s to get down. */
const SINK = 0.85, BOW = 0.4, DOWN_S = 0.3;

/** Her kneel, as the body's hold (bodies.ts fx), or null. */
export function boutBodyFx(w: World, i: number): BodyFx | null {
  const bt = w.bout;
  if (!bt || bt.state[BS.her] !== i) return null;
  const st = bt.state, p = st[BS.phase];
  if (p !== BOUT_PHASE.kneel && p !== BOUT_PHASE.rise) return null;
  const k = p === BOUT_PHASE.kneel ? Math.min(1, st[BS.t] / T(DOWN_S)) : Math.max(0, 1 - st[BS.t] / Math.max(1, st[BS.dur]));
  const a = w.bodies.face[i] * Math.PI * 2;
  return { lift: -SINK * k, lean: BOW * k, away: [Math.cos(a), Math.sin(a)], flash: 0 };
}

export class BoutView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private edge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private fill: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private line: THREE.Group;
  private lineFill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private open: THREE.Group;
  private pulse: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(parent: THREE.Object3D) {
    const mat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const flat = <G extends THREE.BufferGeometry>(g: G, color: number, opacity: number, y: number) => {
      const m = new THREE.Mesh(g.rotateX(-Math.PI / 2) as G, mat(color, opacity));
      m.position.y = y;
      return m;
    };
    this.edge = flat(new THREE.RingGeometry(BOUT.reach - 0.14, BOUT.reach, 72), REACH_COL, 0.9, 0.07);
    this.fill = flat(new THREE.CircleGeometry(BOUT.reach, 72), REACH_COL, 0.25, 0.05);
    const L = BOUT.thrustReach, W = BOUT.thrustHalf * 2;
    this.line = new THREE.Group();
    this.lineFill = flat(new THREE.PlaneGeometry(L, W).translate(L / 2, 0, 0), REACH_COL, 0.5, 0.08);
    this.line.add(flat(new THREE.PlaneGeometry(L, W).translate(L / 2, 0, 0), REACH_COL, 0.2, 0.06), this.lineFill);
    this.open = new THREE.Group();
    this.open.add(flat(new THREE.RingGeometry(0.7, 0.95, 40), OPEN_COL, 1, 0.09), flat(new THREE.CircleGeometry(0.7, 40), OPEN_COL, 0.35, 0.08));
    this.pulse = flat(new THREE.RingGeometry(0.85, 1, 48), 0xffffff, 1, 0.3);
    this.group.add(this.edge, this.fill, this.line, this.open, this.pulse);
    this.parent = parent;
  }

  /** Out of the scene while nobody is near: a hidden group's matrices would still be updated every frame. */
  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const bt = w.bout;
    this.group.visible = !!bt;
    if (!bt) return;
    const st = bt.state, p = st[BS.phase], i = st[BS.her], b = w.bodies;
    const x = b.x[i], y = b.y[i], face = b.face[i] * Math.PI * 2;
    const u = st[BS.dur] ? Math.min(1, (st[BS.t] + alpha) / st[BS.dur]) : 0;
    this.group.position.copy(ground(x, y));

    const swing = p === BOUT_PHASE.swing;
    this.edge.visible = this.fill.visible = p === BOUT_PHASE.raise || swing;
    this.fill.scale.setScalar(swing ? 1 : Math.max(0.01, u));
    this.fill.material.opacity = swing ? 0.6 : 0.22;

    this.line.visible = p === BOUT_PHASE.thrust;
    if (this.line.visible) {
      this.line.rotation.y = -Math.atan2(bt.aim[1], bt.aim[0]); // sim y is scene z
      this.lineFill.scale.x = Math.max(0.01, u);
      this.lineFill.material.opacity = hopNow(w) ? 0.85 : 0.4;
    }

    this.open.visible = p === BOUT_PHASE.open;
    if (this.open.visible) {
      this.open.position.set(Math.cos(face) * HEAD, 0, Math.sin(face) * HEAD);
      this.open.scale.setScalar(1 + 0.12 * Math.sin((st[BS.t] + alpha) * 0.25));
    }

    const rock = st[BS.rockT] / T(BOUT.rock), glance = st[BS.glanceT] / T(BOUT.glance);
    this.pulse.visible = rock > 0 || glance > 0;
    if (this.pulse.visible) {
      this.pulse.scale.setScalar(rock > 0 ? 1 + 2.2 * (1 - rock) : 0.9);
      this.pulse.material.color.setHex(rock > 0 ? 0xffffff : 0x8a8a8a);
      this.pulse.material.opacity = rock > 0 ? rock : glance;
    }
  }
}
