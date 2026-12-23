/**
 * The orderly of the drum room (sim orderly.ts): the infirmary's nurse, standing where the sim has her, with
 *   - her light: a soft green circle on the ground as far as she heals, there only while somebody is hurt, fainter while it is dim
 *   - she ducks away as the drum breaks loose, and is up again to heal once it can hurt
 *   - her lamp, a small green lantern in her hand; and she runs to the old soldier with it,
 *     the ground's circle going out as she sets off, kneels and sets it down (orderlyPlace); it flickers out as the lesson ends
 *   - a green line from her to a wizard she has just got up, and a ring where they stand
 * She is no body, so she is posed here (as townsfolk.ts poses the scenery people). All of it is read from w.drum.
 */
import * as THREE from 'three';
import { DRUM_PHASE, DS, KIND, MAX_SEATS, ORDERLY, ORDERLY_LEAD, leadBody, T, drumAt, drumOver, lampSpent, nearestSeat, orderlyAt, orderlyLight, orderlyPlace, practiceDrum, speakingFor, type OrderlyPlace, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';

const LIGHT = 0x5fe08a, DARK = 0x14201a;
/** Heights (u) the line runs between. */
const FROM_Y = 2, TO_Y = 1.2;
/** s the ground's circle takes to fade as the drum splits. s into her `kneel` clip she is down on one knee, and how far on a breath takes her, s each way. */
const FADE = 0.4, KNELT = 0.25, BREATH = 0.12, BREATHS = 1.6;
/** u: her lamp hangs this far below her hand, and stands this far from her as she kneels, toward the old soldier. */
const HANG = 0.6, SET_DOWN = 0.95;
/** Her lamp's size, and u its light reaches on the ground. */
const LAMP = 1.5, POOL = 2.2;
/** u she shrinks back from the drum as it breaks loose, s that takes, and s into it running wild that she is up again. */
const DUCK = { back: 1.3, by: 0.25, up: 0.6 };
/** How fast she turns (per s). */
const TURN = 8;

export class OrderlyView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private holder = tag(new THREE.Group(), 'bodies');
  private inst: Inst | null = null;
  private face = NaN;
  /** How far her circle is there, 0 to 1, eased. */
  private shown = 0;
  private last = 0;
  private disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private edge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private glow = new THREE.PointLight(LIGHT, 0, 9, 1.5);
  private lamp = tag(new THREE.Group(), 'bodies');
  private glass = new THREE.MeshBasicMaterial({ color: LIGHT });
  /** The lamp's light on the ground by it. */
  private pool = new THREE.Mesh(poolGeo(), new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true, vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  private hand: THREE.Object3D | null = null;
  private lines: { beam: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>; ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> }[] = [];

  constructor(parent: THREE.Object3D) {
    const mat = (opacity: number) => new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true, opacity, depthWrite: false });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(ORDERLY.reach, 56).rotateX(-Math.PI / 2), mat(0.2));
    this.edge = new THREE.Mesh(new THREE.RingGeometry(ORDERLY.reach - 0.12, ORDERLY.reach, 72).rotateX(-Math.PI / 2), mat(0.8));
    this.disc.position.y = 0.05;
    this.edge.position.y = 0.06;
    this.glow.position.y = 1.2;
    this.holder.scale.setScalar(BODY_SCALE);
    const brass = new THREE.MeshLambertMaterial({ color: 0x9a7434 }), part = (g: THREE.BufferGeometry, y: number, m: THREE.Material) => {
      const o = new THREE.Mesh(g, m);
      o.position.y = y; o.castShadow = true;
      this.lamp.add(o);
    };
    part(new THREE.CylinderGeometry(0.17, 0.2, 0.07, 10), 0.035, brass);
    part(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 10), 0.2, this.glass);
    for (let k = 0; k < 4; k++) { const a = (k + 0.5) * (Math.PI / 2), bar = new THREE.BoxGeometry(0.03, 0.27, 0.03).translate(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15); part(bar, 0.2, brass); }
    part(new THREE.CylinderGeometry(0.06, 0.18, 0.09, 10), 0.375, brass);
    part(new THREE.TorusGeometry(0.075, 0.014, 6, 14), 0.48, brass);
    this.lamp.scale.setScalar(LAMP);
    this.group.add(this.disc, this.edge, this.glow, this.holder, this.lamp, this.pool);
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
    // once she leads the way down she is a body of her own (guide.ts)
    this.group.visible = !!d && (practiceDrum(w) || leadBody(w, ORDERLY_LEAD) < 0);
    if (!d || !this.group.visible) return;
    this.glow.visible = practiceDrum(w); // as the drum's (view3d/drum.ts)
    const [ox, oy] = orderlyAt(w), [cx, cy] = drumAt(w), light = orderlyLight(w), lit = light > 0, k = 0.45 + 0.55 * light, t = now / 1000;
    this.group.position.copy(ground(ox, oy));
    const at = orderlyPlace(w), moved = at.gone > 0, phase = d.state[DS.phase], age = d.state[DS.t] / 60;
    const by = Math.min(0.1, Math.max(0, t - this.last)), needed = lit && !moved && somebodyHurt(w, cx, cy);
    this.shown = Math.max(0, Math.min(1, this.shown + (needed ? by : -by) / FADE));
    this.disc.visible = this.edge.visible = this.shown > 0;
    this.disc.material.opacity = this.shown * k * (0.18 + 0.03 * Math.sin(t * 2));
    this.edge.material.opacity = this.shown * 0.8 * k;
    this.glow.intensity = 3 * light;

    const b = w.bodies;
    // she watches the drum, and looks to the nearest wizard while she speaks
    const to = speakingFor(w, 'orderly') >= 0 ? nearestSeat(w, ox, oy) : -1;
    let face = moved ? Math.atan2(at.dy, at.dx) : to >= 0 ? Math.atan2(b.y[to] - oy, b.x[to] - ox) : Math.atan2(cy - oy, cx - ox);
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
    const turn = 1 - Math.exp(-TURN * by);
    this.last = t;
    this.face = Number.isNaN(this.face) ? face : this.face + Math.atan2(Math.sin(face - this.face), Math.cos(face - this.face)) * turn;
    const duck = moved ? 0 : phase === DRUM_PHASE.breaking ? Math.min(1, age / DUCK.by) : phase === DRUM_PHASE.wild ? Math.max(0, 1 - Math.max(0, age - DUCK.up) / DUCK.by) : 0, far = Math.hypot(at.x - cx, at.y - cy) || 1;
    this.holder.position.copy(ground(at.x + ((at.x - cx) / far) * DUCK.back * duck, at.y + ((at.y - cy) / far) * DUCK.back * duck).sub(this.group.position));
    this.pose(t, this.face, at, duck > 0.4);
    this.light(w, t, at, light);
  }

  /** Her lamp: in her hand, or on the ground by the old soldier; lit till it flickers out there. */
  private light(w: World, t: number, at: OrderlyPlace, light: number): void {
    const dying = (lampSpent(w) - ORDERLY.flicker) / ORDERLY.dying, spent = drumOver(w);
    // two dips and a last flare before it is gone
    const burn = spent || dying >= 1 ? 0 : dying > 0 ? Math.max(0, (1 - dying) * (0.55 + 0.45 * Math.sin(dying * 31)) + (dying > 0.72 && dying < 0.84 ? 0.5 : 0)) : light > 0 ? 0.45 + 0.55 * light : 0.8;
    this.glass.color.setHex(DARK).lerp(LIT, Math.min(1, burn));
    if (at.knelt > 0) {
      const a = Math.atan2(at.dy, at.dx) + 0.7;
      this.lamp.position.set(this.holder.position.x + Math.cos(a) * SET_DOWN, this.holder.position.y, this.holder.position.z + Math.sin(a) * SET_DOWN);
    } else if (this.hand) {
      this.hand.getWorldPosition(this.lamp.position);
      this.group.worldToLocal(this.lamp.position);
      this.lamp.position.y -= HANG;
    }
    this.lamp.visible = at.knelt > 0 || !!this.hand;
    // on the ground under it once the healing circle is gone, which lights it before
    this.pool.visible = at.gone > 0 && burn > 0;
    this.pool.material.opacity = 0.75 * burn;
    this.pool.position.set(this.lamp.position.x, this.holder.position.y + 0.07, this.lamp.position.z);
  }

  private pose(t: number, face: number, at: OrderlyPlace, ducks: boolean): void {
    const m = model('nurse');
    if (!m) return;
    if (!this.inst) {
      this.inst = instance('nurse', m, litLook);
      this.inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.hand = this.inst.root.getObjectByName('RightHand') ?? null;
      this.holder.add(this.inst.root);
    }
    const { look, run } = m.meta.clips, dur = look?.duration ?? 1, on = at.gone > 0;
    this.holder.updateMatrixWorld(true);
    pose(this.inst, m, ducks ? { move: 'kneel', t: KNELT, face, flash: false, hl: 0.06 } : at.knelt >= 0 ? { move: 'kneel', t: KNELT + BREATH * (0.5 - 0.5 * Math.cos((t / BREATHS) * Math.PI)), face, flash: false, hl: 0.15 }
      : on ? { move: 'run', t: ((at.gone / ((run.stride ?? 1) * BODY_SCALE)) % 1) * run.duration, face, flash: false, hl: 0.1 }
        : { move: 'look', t: t % dur, face, flash: false }, 'orderly');
  }
}

/** Is a wizard at the drum short of health, or down? */
function somebodyHurt(w: World, cx: number, cy: number): boolean {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard && b.hp[i] < b.maxHp[i] && Math.hypot(b.x[i] - cx, b.y[i] - cy) < HURT_NEAR) return true;
  return false;
}
/** u from the drum a hurt wizard is still one of hers. */
const HURT_NEAR = 16;

/** A flat round of light, full in the middle and gone at its edge. */
function poolGeo(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(POOL, 40).rotateX(-Math.PI / 2), n = g.getAttribute('position').count, c = new Float32Array(n * 3);
  c.fill(0.6, 0, 3); // (its first point is the middle, the rest its edge)
  return g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

const X = new THREE.Vector3(1, 0, 0), LIT = new THREE.Color(0x9dffbb);
