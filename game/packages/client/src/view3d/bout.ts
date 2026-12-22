/**
 * The sergeant's bout (sim bout.ts): she is a body with her own model (bodies.ts), and boutBodyFx poses her from her
 * phase; BoutView adds what has to read from the game camera:
 *   - the swing's reach on the ground, filling while the maul is up and flashing as it swings
 *   - a thrust's line, filling until it goes, brighter once a hop beats it
 *   - the opening: a gold ring where the maul's head lies
 *   - a ring as a Heavy rocks her, a short grey one as a blow glances off
 * All of it is read from w.bout, so a rollback needs nothing undone.
 */
import * as THREE from 'three';
import { ARCH, BOUT, BOUT_PHASE, BS, GATE_HOLD, GP, GS, POST, T, atGate, comradeOf, comrades, hopNow, sergeantAtGate, shieldAgainst, type World } from '@wizard-sim/sim';
import { SWORD, model } from '../art/model-pose';
import { tag } from '../census';
import type { BodyFx } from './fx/infusion';

const REACH_COL = 0xff5a2a, OPEN_COL = 0xffd23a;
/** u in front of her that the maul's head comes down (tools/sprites-3d/sergeant_moves.py puts it there). */
const HEAD = 1.9;
/**
 * Clip times (s) of her moves, as sergeant_moves.py keys them. The smash: the maul is up, sways there, falls, is on the
 * ground, and she leans on it. The thrust: drawn back, held, out, and back on her shoulder. The kneel: down.
 */
const SMASH = { up: 0.5, fall: 1.1, hit: 1.7, lean: 1.95, end: 3.3 };
const THRUST = { drawn: 0.35, go: 0.5, out: 0.65, end: 1.7 };
const KNEEL = { down: 0.5, end: 2.5 }, ROCK_S = 0.5;
/** How fast she sways with the maul up, and breathes leaning on it, against the clip's own time. */
const SWAY = 0.3, BREATHE = 0.5;

/** From `a` round to `b` and again, `t` s in: both ends are the same pose. */
const round = (a: number, b: number, t: number): number => a + (t % (b - a));

const play = (move: string, at: number, walk?: BodyFx['walk']): BodyFx => ({ lift: 0, lean: 0, away: [1, 0], flash: 0, move, t: at, walk });
/** The maul up, `t` s in: she sways with it; and falling, `u` of the way. */
const maulUp = (t: number): BodyFx => play('smash', t < SMASH.up ? t : round(SMASH.up, SMASH.fall, (t - SMASH.up) * SWAY), 'legs');
const maulFalls = (u: number): BodyFx => play('smash', SMASH.fall + (SMASH.hit - SMASH.fall) * u ** 1.5);

let gateAsked = false;
/** Fetches the gate's people as the battery's well runs dry, some seconds before they run in: a start there has none of them loaded. */
export function loadGate(w: World): void {
  if (gateAsked || !w.battery || !(w.battery.wellT[1] > 0 || w.battery.guard[GS.came])) return;
  gateAsked = true;
  for (const slug of ['sergeant', 'guard', ...comrades(w).map((p) => p.model)]) model(slug);
}

/** The south gate's people at the battery (sim battery-guard.ts): her swing, and what the ones you saved have in hand; null for anybody else. */
export function gateBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.battery) return null;
  const friend = comradeOf(w, i);
  if (friend) return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: friend.carries ? [SWORD, friend.carries] : [SWORD] };
  if (sergeantAtGate(w) !== i) return null;
  const g = w.battery.guard, t = (g[GS.t] + alpha) / 60;
  if (w.bodies.down[i] > 0) return play('kneel', Math.min(KNEEL.end, T(GATE_HOLD.out) / 60 - (w.bodies.down[i] - alpha) / 60));
  switch (g[GS.phase]) {
    case GP.raise: return maulUp(t);
    case GP.swing: return maulFalls(Math.min(1, t / GATE_HOLD.swing));
    case GP.lean: return play('smash', Math.min(SMASH.end, SMASH.hit + t));
    default: return play('idle', round(0, IDLE_S, w.clock[0] / 60), 'whole');
  }
}

/** Her pose in the yard, as the body's own clip and its time (bodies.ts fx); null for anybody else. `alpha` is the way to the next step. */
export function boutBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const bt = w.bout;
  if (!bt || bt.state[BS.her] !== i || w.bodies.arch[i] !== ARCH.sergeant) return null;
  const st = bt.state, p = st[BS.phase], t = (st[BS.t] + alpha) / 60, dur = Math.max(1, st[BS.dur]) / 60, u = Math.min(1, t / dur);
  // a Heavy rocks her: in the opening, and as she slides back from it (line-bout.ts)
  if (st[BS.rockT] > 0 && (p === BOUT_PHASE.open || p === BOUT_PHASE.thrown)) return play('rock', ROCK_S * (1 - (st[BS.rockT] - alpha) / T(BOUT.rock)));
  switch (p) {
    case BOUT_PHASE.raise: case BOUT_PHASE.lift:
      return maulUp(t);
    case BOUT_PHASE.swing: return maulFalls(u);
    case BOUT_PHASE.open: {
      const lean = SMASH.hit + t;
      return play('smash', lean < SMASH.lean ? lean : round(SMASH.lean, SMASH.end, (lean - SMASH.lean) * BREATHE));
    }
    case BOUT_PHASE.thrust: {
      const jab = t - (dur - BOUT.jab); // the draw is squeezed as her thrusts quicken
      return play('thrust', jab > 0 ? THRUST.go + (THRUST.out - THRUST.go) * (jab / BOUT.jab) : Math.min(THRUST.go, (t / Math.min(THRUST.drawn, dur - BOUT.jab)) * THRUST.drawn));
    }
    case BOUT_PHASE.recover: if (st[BS.line]) break; // no thrust to draw back from
      return play('thrust', THRUST.out + (THRUST.end - THRUST.out) * u);
    case BOUT_PHASE.kneel: return play('kneel', Math.min(KNEEL.end, t));
    case BOUT_PHASE.rise: return play('kneel', KNEEL.down * (1 - u));
  }
  return play('idle', round(0, IDLE_S, w.clock[0] / 60), 'whole');
}
const IDLE_S = 3.5;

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
    this.group.visible = !!bt && bt.state[BS.her] >= 0; // gone to the battery, she leaves no marks here
    if (!bt || !this.group.visible) return;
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

/** The kite shield's outline, u: flat across the top, coming to a point below. */
function kite(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, h * 0.4);
  s.quadraticCurveTo(0, h * 0.52, w / 2, h * 0.4);
  s.quadraticCurveTo(w * 0.46, -h * 0.12, 0, -h / 2);
  s.quadraticCurveTo(-w * 0.46, -h * 0.12, -w / 2, h * 0.4);
  return s;
}
/** Where the shield hangs at rest and where it is held up: u ahead of him, to his left, over the ground, and turned (rad) from the way he faces. */
const REST = { ahead: 0.1, left: 0.62, up: 1.25, turn: -1.35 }, UP = { ahead: 0.85, left: 0.15, up: 1.85, turn: 0 };

/**
 * The gate guard's shield: on his arm at his side, raised in front of him while an archer is shooting at the gate's
 * people (sim battery-guard.ts shieldAgainst). His model has none of its own.
 */
export class GateShield {
  private readonly group = new THREE.Group();
  private raised = 0;
  private last = 0;

  constructor(private readonly parent: THREE.Object3D) {
    const gilt = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.4, metalness: 0.75 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x24498f, roughness: 0.55, metalness: 0.2 });
    const hide = new THREE.MeshStandardMaterial({ color: 0x5a3a26, roughness: 0.85 });
    const slab = (s: THREE.Shape, depth: number, mat: THREE.Material, z: number) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), mat);
      m.position.z = z; m.castShadow = true;
      return m;
    };
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), gilt);
    boss.position.set(0, 0.08, 0.14); boss.scale.z = 0.6;
    // leather behind, a gilt rim, the academy's blue on the face
    this.group.add(slab(kite(1.0, 1.38), 0.03, hide, -0.06), slab(kite(1.15, 1.55), 0.07, gilt, 0), slab(kite(0.95, 1.32), 0.04, blue, 0.07), boss);
    tag(this.group, 'bodies');
  }

  /** `at` gives where body i is drawn (sim u), `ground` the scene point of the ground there, `now` in seconds. */
  sync(w: World, at: (i: number) => [number, number], ground: (x: number, y: number) => THREE.Vector3, now: number): void {
    const i = w.battery ? w.battery.post.indexOf(POST.guard) : -1;
    if (i < 0 || !atGate(w, i) || w.bodies.down[i] > 0) { this.group.removeFromParent(); this.raised = 0; return; }
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    this.raised += ((shieldAgainst(w, i) >= 0 ? 1 : 0) - this.raised) * (1 - Math.exp(-dt * 12));
    const k = this.raised, mix = (a: number, b: number) => a + (b - a) * k;
    const f = w.bodies.face[i] * Math.PI * 2, fx = Math.cos(f), fy = Math.sin(f), ahead = mix(REST.ahead, UP.ahead), left = mix(REST.left, UP.left);
    const [x, y] = at(i), p = ground(x + fx * ahead + fy * left, y + fy * ahead - fx * left);
    this.group.position.set(p.x, p.y + mix(REST.up, UP.up), p.z);
    // its face (local +z) turns with him: sim y is scene z
    this.group.rotation.y = Math.PI / 2 - f - mix(REST.turn, UP.turn);
  }
}
