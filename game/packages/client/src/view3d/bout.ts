/**
 * The sergeant at her lesson (sim yard-lesson.ts, bout.ts; the old soldier is view3d/old-soldier.ts): she is a body with her own
 * model (bodies.ts), and boutBodyFx poses her from her phase; BoutView adds what has to read from the game camera:
 *   - the swing's reach on the ground, filling while the maul is up and flashing as it swings
 *   - the arc the maul's head draws as she shows the Sweep
 *   - a short grey ring as a blow glances off her
 * All of it is read from w.bout, so a rollback needs nothing undone.
 */
import * as THREE from 'three';
import { ARCH, BOUT, DRUM_PHASE, DS, BOUT_PHASE, BS, YARD_LESSON, GATE_HOLD, GP, GS, POST, T, atGate, comradeOf, comrades, pointsWest, sergeantAtGate, shieldAgainst, gateSwing, type World } from '@wizard-sim/sim';
import { SWORD, model } from '../art/model-pose';
import { tag } from '../census';
import type { BodyFx } from './fx/infusion';

const REACH_COL = 0xff5a2a, ARC_COL = 0xfff0c8;
/** u from her middle that the maul's head goes round as she spins, how wide its arc is drawn, and the turn it trails. */
const HEAD = 2.5, ARC_WIDE = 0.8, TRAIL = 0.45;
/** At the main gate the arc is gone by this much of her turn, over the turn before it: the guard she saves sits just past where it would end. */
const GATE_ARC = { gone: 0.75, over: 0.25 };
/**
 * Clip times (s) of her moves, as sergeant_moves.py keys them. The smash: the maul is up, sways there, falls, is on the
 * ground, and she leans on it. The kneel: down.
 */
const SMASH = { up: 0.5, fall: 1.1, hit: 1.7, lean: 1.95, end: 3.3 };
const KNEEL = { down: 0.5, end: 2.5 };
/** Her thrust: drawn back, the maul straight out in front of her, and home. */
const THRUST = { back: 0.35, out: 0.72, end: 1.7 };
/** As the drum breaks loose: s of her starting back (the `rock` clip, held at its furthest), how far (u), how high she jumps, and how far she leans from it (rad). */
const START = { rock: 0.24, by: 0.22, back: 1.1, up: 0.35, lean: 0.3 };
/** s into it running wild she takes to come back to her place and point the maul at the middle of it. */
const POINTS = 0.5;
/** Turns she winds up the other way before she spins. */
const WIND_UP = 0.14;
/** How fast she sways with the maul up, against the clip's own time. */
const SWAY = 0.3;

/** From `a` round to `b` and again, `t` s in: both ends are the same pose. */
const round = (a: number, b: number, t: number): number => a + (t % (b - a));

const play = (move: string, at: number, walk?: BodyFx['walk']): BodyFx => ({ lift: 0, lean: 0, away: [1, 0], flash: 0, move, t: at, walk });
/** The maul up, `t` s in: she sways with it; and falling, `u` of the way. */
const maulUp = (t: number): BodyFx => play('smash', t < SMASH.up ? t : round(SMASH.up, SMASH.fall, (t - SMASH.up) * SWAY), 'legs');
const maulFalls = (u: number): BodyFx => play('smash', SMASH.fall + (SMASH.hit - SMASH.fall) * u ** 1.5);

/** Back to where she stands ready, `u` of the way: from holding it up, or from the ground through the end of the clip. */
const maulLowers = (from: number, u: number): BodyFx => play('smash', from === SMASH.up ? SMASH.up * (1 - u) : from + (SMASH.end - from) * u);
/** The turn (0..1, from -WIND_UP) she has made `t` s into showing the Sweep. */
const spun = (t: number): number => {
  if (t < YARD_LESSON.wind) { const u = t / YARD_LESSON.wind; return -WIND_UP * u * (2 - u); }
  const u = Math.min(1, (t - YARD_LESSON.wind) / YARD_LESSON.spin);
  return -WIND_UP + (1 + WIND_UP) * (1 - (1 - u) ** 1.6);
};
/** Showing the Sweep: she winds up, and goes all the way round with the maul held straight out; `way` -1 the other way round. */
export function spins(t: number, way = 1): BodyFx {
  const at = t < YARD_LESSON.wind ? THRUST.back * Math.min(1, t / (YARD_LESSON.wind * 0.6)) + (THRUST.out - THRUST.back) * Math.max(0, (t / YARD_LESSON.wind - 0.6) / 0.4)
    : t < YARD_LESSON.wind + YARD_LESSON.spin ? THRUST.out : THRUST.out + (THRUST.end - THRUST.out) * Math.min(1, (t - YARD_LESSON.wind - YARD_LESSON.spin) / YARD_LESSON.home);
  return { ...play('thrust', at), turn: spun(t) * Math.PI * 2 * way };
}

/** The drum goes wrong: she starts back from it with a jump; then she stands her ground and points the maul at the brass. Null while it's calm or stopped. */
function alarmed(w: World, i: number, alpha: number): BodyFx | null {
  const ds = w.drum?.state, p = ds?.[DS.phase];
  if (!ds || (p !== DRUM_PHASE.breaking && p !== DRUM_PHASE.wild && p !== DRUM_PHASE.brake)) return null;
  const f = w.bodies.face[i] * Math.PI * 2, t = (ds[DS.t] + alpha) / 60, away: [number, number] = [-Math.cos(f), -Math.sin(f)];
  if (p === DRUM_PHASE.breaking) {
    const u = Math.min(1, t / START.by), back = START.back * u * (2 - u);
    return { ...play('rock', START.rock * u), lift: START.up * Math.sin(Math.PI * u), off: [away[0] * back, away[1] * back], away, lean: START.lean * u };
  }
  const u = p === DRUM_PHASE.wild ? Math.min(1, t / POINTS) : 1, back = START.back * (1 - u);
  return { ...play('thrust', THRUST.back + (THRUST.out - THRUST.back) * u + 0.03 * Math.sin(t * 9) * u), off: [away[0] * back, away[1] * back], away, lean: START.lean * (1 - u) };
}

/** She points the maul the way she faces, `t` s in, and holds it there. */
const points = (t: number): BodyFx => { const u = Math.min(1, t / POINTS); return play('thrust', THRUST.back + (THRUST.out - THRUST.back) * u + 0.02 * Math.sin(t * 2.2) * u); };

let gateAsked = false;
/** Fetches the gate's people as the battery's well runs dry, some seconds before they run in: a start there has none of them loaded. */
export function loadGate(w: World): void {
  if (gateAsked || !w.battery || !(w.battery.wellT[1] > 0 || w.battery.guard[GS.came])) return;
  gateAsked = true;
  for (const slug of ['sergeant', 'guard', ...comrades(w).map((p) => p.model)]) model(slug);
}

/** What somebody saved at the infirmary has in hand here, as the model's props. */
export const inHand = (p: { carries?: string }): string[] => (p.carries ? [SWORD, p.carries] : [SWORD]);
/** The south gate's people at the battery (sim battery-guard.ts): her swing, and what the ones you saved have in hand; null for anybody else. */
export function gateBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.battery) return null;
  const friend = comradeOf(w, i);
  if (friend) return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: inHand(friend) };
  if (sergeantAtGate(w) !== i) return null;
  const g = w.battery.guard, t = (g[GS.t] + alpha) / 60;
  if (w.bodies.down[i] > 0) return play('kneel', Math.min(KNEEL.end, T(GATE_HOLD.out) / 60 - (w.bodies.down[i] - alpha) / 60));
  switch (g[GS.phase]) {
    case GP.raise: return maulUp(t);
    case GP.swing: return maulFalls(Math.min(1, t / GATE_HOLD.swing));
    case GP.lean: return play('smash', Math.min(SMASH.end, SMASH.hit + t));
    default: {
      const said = pointsWest(w);
      return said >= 0 ? points((said + alpha) / 60) : play('idle', round(0, IDLE_S, w.clock[0] / 60), 'whole');
    }
  }
}

/** Her pose in the yard, as the body's own clip and its time (bodies.ts fx); null for anybody else. `alpha` is the way to the next step. */
export function boutBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const bt = w.bout;
  if (!bt || bt.state[BS.her] !== i || w.bodies.arch[i] !== ARCH.sergeant) return null;
  const st = bt.state, p = st[BS.phase], t = (st[BS.t] + alpha) / 60, dur = Math.max(1, st[BS.dur]) / 60, u = Math.min(1, t / dur);
  switch (p) {
    case BOUT_PHASE.spin: return spins(t);
    case BOUT_PHASE.raise: return maulUp(t);
    case BOUT_PHASE.swing: return maulFalls(u);
    case BOUT_PHASE.lean: return play('smash', SMASH.hit + Math.min(t, SMASH.lean - SMASH.hit));
    case BOUT_PHASE.lower: return maulLowers(st[BS.held] > 0 ? SMASH.up : SMASH.lean, u);
  }
  return alarmed(w, i, alpha) ?? play('idle', round(0, IDLE_S, w.clock[0] / 60), 'whole');
}
const IDLE_S = 3.5;

export class BoutView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private edge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private fill: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private arc: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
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
    // full behind the maul's head (+x) and gone at the end of its trail
    const arc = new THREE.RingGeometry(HEAD - ARC_WIDE / 2, HEAD + ARC_WIDE / 2, 48, 1, 0, TRAIL * Math.PI * 2), n = arc.getAttribute('position').count, fade = new Float32Array(n * 4).fill(1);
    for (let k = 0; k < n; k++) fade[k * 4 + 3] = (1 - (k % 49) / 48) ** 1.5;
    arc.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    this.arc = flat(arc, ARC_COL, 0.85, 1.35);
    this.arc.material.vertexColors = true; this.arc.material.side = THREE.DoubleSide;
    this.pulse = flat(new THREE.RingGeometry(0.85, 1, 48), 0xffffff, 1, 0.3);
    this.group.add(this.edge, this.fill, this.arc, this.pulse);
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

    // at the main gate (gate-fight.ts) it goes the other way round
    const gate = gateSwing(w), way = gate >= 0 ? -1 : 1, t = ((gate >= 0 ? gate : st[BS.t]) + alpha) / 60 - YARD_LESSON.wind;
    this.arc.visible = (gate >= 0 || p === BOUT_PHASE.spin) && t > 0 && t < YARD_LESSON.spin + 0.2;
    if (this.arc.visible) {
      const turned = spun(t + YARD_LESSON.wind);
      this.arc.rotation.y = -(face + turned * Math.PI * 2 * way);
      this.arc.scale.z = way;
      this.arc.material.opacity = 0.85 * Math.min(1, t / 0.15, 1 - (t - YARD_LESSON.spin) / 0.2, gate >= 0 ? Math.max(0, (GATE_ARC.gone - turned) / GATE_ARC.over) : 1);
    }

    const glance = st[BS.glanceT] / T(BOUT.glance);
    this.pulse.visible = glance > 0;
    if (this.pulse.visible) {
      this.pulse.scale.setScalar(0.9);
      this.pulse.material.color.setHex(0x8a8a8a);
      this.pulse.material.opacity = glance;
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
