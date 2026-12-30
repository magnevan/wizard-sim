/**
 * The gang's chief in the innkeeper's armchair (sim chair.ts): the chair on its two poles, carried, tipped over and in pieces; how he sits,
 * throws, falls out of it and is picked up again; and the arms of those who carry him. Read from the world alone.
 */
import * as THREE from 'three';
import chairUrl from '../../../../content/assets/goblins/armchair.glb?url';
import brokenUrl from '../../../../content/assets/goblins/armchair-broken.glb?url';
import hamUrl from '../../../../content/assets/goblins/ham.glb?url';
import poleUrl from '../../../../content/assets/goblins/pole.glb?url';
import { CHAIR, CHAIR_PHASE, SIM_HZ, chairNow, moment, neighbourAt, type ChairNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { liveMeta } from '../art/model-pose';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import type { BodyFx } from './fx/infusion';
import { smooth } from './patients';

export const CHIEF_MODEL = 'goblin-chief';
/** u: how high the chair is carried, stood on its poles; and how thick they are. */
const HIGH = 1.15, POLE = 0.09;
/** u from the chair's middle to each pole, outside those who carry it so that both are seen; and how much longer they are than the model. */
const POLES = { off: 1.45, long: 1.2 };
/** u from the chair's middle to the edge it falls over by. */
const EDGE = 1.5;
/** Turns/s of the sway as they walk, and how far it goes, rad and u. */
const SWAY = { every: 1.9, rolls: 0.045, bobs: 0.05 };
/** s into his throw that the ham leaves his hand (sim CHAIR.windup), and all of the move; then how long he takes to sit down in a sulk, and to give an order. */
const THROW_S = 1.2, SULKS = 1.6, ORDER = 1.5;

/** The chair hangs where it was carried and nobody has it any more: s in which it turns so that he is seen, at which he looks to one side and the other and one pole drops, and rad it leans by then; and at which it falls with him in it. */
const HANGS = { turns: 0.7, left: 0.75, right: 1.35, pole: 1.5, ahead: 2, leans: 0.17, falls: 2.45 };
/** Everybody has come: s at which he gets up; at which the first of them brings a pitchfork down, from each to the next, and at which all do at once; u they lift it and s that takes; rad he looks to each side. */
const VILLAGE = { up: 0.45, first: 2.15, each: 0.17, all: 4.05, lifts: 0.95, takes: 0.26, looks: 1 };
/** Which of the two is on, and s into it. */
const acting = (w: World, more: number): { name: string; t: number } | undefined => { const m = moment(w); return m && (m.name === 'hangs' || m.name === 'village') ? { name: m.name, t: m.t + more / SIM_HZ } : undefined; };
const ramp = (a: number, b: number, x: number): number => smooth(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** u that the pitchfork of body i is off the ground as the village looks down at him, 0 as it strikes. */
export function forkUp(w: World, i: number, more: number): number {
  const a = acting(w, more), n = neighbourAt(w, i);
  if (a?.name !== 'village' || n < 0) return 0;
  const one = (at: number): number => { const k = (at - a.t) / VILLAGE.takes; return k < 0 || k > 2 ? 0 : k > 1 ? smooth(2 - k) : Math.sqrt(k); };
  return VILLAGE.lifts * Math.max(one(VILLAGE.first + n * VILLAGE.each), one(VILLAGE.all));
}
/** Him, t s into it: from one end of them to the other, and a start as they all strike at once. */
function faced(t: number): { glance: number; stoop: number } {
  const from = VILLAGE.first, look = VILLAGE.looks * (ramp(from, from + 0.3, t) - 2 * ramp(from + 0.6, from + 1.3, t) + ramp(VILLAGE.all - 0.25, VILLAGE.all, t));
  return { glance: look, stoop: 0.3 * Math.max(0, 1 - Math.abs(t - VILLAGE.all - 0.12) / 0.3) };
}
/** Body i, whose pose is `fx`, as it lifts its pitchfork and brings it down: its hand goes with it, and its shoulders. */
export function strikesFork(w: World, i: number, fx: BodyFx | null, more: number): BodyFx | null {
  const k = fx?.reach ? forkUp(w, i, more) / VILLAGE.lifts : 0;
  return k > 0 ? { ...fx!, lift: fx!.lift + 0.1 * k, reach: [fx!.reach![0], 1, -0.55 + 1.05 * k, 0.9], stoop: 0.14 * (1 - k) } : fx;
}
/** The way he and the chair were turned when it was let go of, turns; a new one each time he is carried. */
let held = 0;
/** The way the chair is turned: as it hangs it comes round as far as the fall would bring it (sim chair.ts down), and stays so. */
function turned(c: ChairNow, a: { name: string; t: number } | undefined): number {
  if (c.phase === CHAIR_PHASE.borne || c.phase === CHAIR_PHASE.flees) held = c.face;
  if (a?.name !== 'hangs') return c.face;
  const d = c.face - held; return held + (d - Math.round(d)) * ramp(0, HANGS.turns, a.t);
}

/** How far over the chair is, 0 up to 1 on its side, and how high it is carried, 0 to 1. */
function stands(c: ChairNow, a: number, acts?: { name: string; t: number }): { over: number; up: number } {
  const t = acts?.name === 'hangs' ? Math.max(0, acts.t - HANGS.falls) : c.t + a / 60, back = smooth((c.lift + (c.lift ? a / 60 : 0)) / CHAIR.lifts);
  if (c.phase === CHAIR_PHASE.down) { const u = Math.min(1, t / (CHAIR.falls * 0.55)); return { over: u * u * (1 - back), up: Math.max(0, 1 - u * 1.6) + back }; }
  return c.phase === CHAIR_PHASE.afoot || c.phase === CHAIR_PHASE.sulks ? { over: 1, up: 0 } : { over: 0, up: 1 };
}
const jolt = (c: ChairNow, a: number, moves: number): { roll: number; bob: number } => { const s = (c.t + a / 60) * SWAY.every * Math.PI * 2 * (c.fleeing ? 1.6 : 1); return { roll: Math.sin(s / 2) * SWAY.rolls * moves, bob: Math.abs(Math.sin(s / 2)) * SWAY.bobs * moves }; };

/** How the chief sits, throws, lies and is picked up; null for anybody else, and for him on his feet. */
export function chairBodyFx(w: World, i: number, alpha: number, more = 0): BodyFx | null {
  const c = chairNow(w);
  if (!c) return null;
  const now = (w.clock[0] + alpha) / 60, clips = liveMeta(CHIEF_MODEL)?.clips ?? {};
  // (his fall out of it, and what follows until he is up, are made round the chair: drawn from where it stands, not from where he lies)
  const by: [number, number] = [c.x - w.bodies.x[i], c.y - w.bodies.y[i]], short = Math.hypot(...by) < CHAIR.lands * 0.5 && c.t > CHAIR.falls && !c.lift, side = c.face * Math.PI * 2;
  if (short) { by[0] += Math.sin(side) * CHAIR.lands * 0.7; by[1] -= Math.cos(side) * CHAIR.lands * 0.7; }
  const play = (move: string, t: number, lift = 0, off?: [number, number]): BodyFx => ({ lift, lean: 0, away: [1, 0], flash: 0, move, t: Math.min(t, (clips[move]?.duration ?? 1) - 1e-3), ...(off && { off }) });
  const loop = (move: string, t: number): number => t % (clips[move]?.duration ?? 1);
  if (c.bearers.includes(i)) return { lift: 0, lean: 0, away: [1, 0], flash: 0, reach: [0.9, 0.5, 0.35] };
  if (c.chief !== i) return null;
  const acts = acting(w, more), { up } = stands(c, alpha, acts), t = c.t + alpha / 60, high = up * (HIGH + POLE);
  if (c.phase === CHAIR_PHASE.borne || c.phase === CHAIR_PHASE.flees) {
    if (c.aim >= 0) return play('sit-throw', c.aim * CHAIR.windup, high);
    const since = c.threw + alpha / 60;
    if (c.roused && since < THROW_S - CHAIR.windup) return play('sit-throw', CHAIR.windup + since, high);
    // (his left arm sends them somewhere, his right one throws)
    if (c.says >= 0 && c.says < ORDER) return play('sit-order', c.says, high);
    return play('sit', loop('sit', now), high);
  }
  // (as he gets up he comes to where the chair stood, in the clip: he is held back by as much, so that he gets up where he lies)
  const gets = (s: number): BodyFx => { const k = 1 - ramp(0.05, 0.55, s); return play('get-up', s, 0, [by[0] * k, by[1] * k]); };
  if (acts?.name === 'hangs') {
    const falls = acts.t - HANGS.falls;
    if (falls >= 0) return falls < CHAIR.falls ? play('tip', falls, high, by) : play('kick', loop('kick', falls - CHAIR.falls), 0, by);
    // (a look to one side, a look to the other, and then straight ahead: it has come to him)
    const s = acts.t, look = -0.95 * ramp(HANGS.left - 0.15, HANGS.left + 0.1, s) + 1.9 * ramp(HANGS.right - 0.15, HANGS.right + 0.12, s) - 0.95 * ramp(HANGS.ahead - 0.1, HANGS.ahead + 0.12, s);
    return { ...play('sit', loop('sit', s), high, by), glance: look, turn: (turned(c, acts) - w.bodies.face[i]) * Math.PI * 2 };
  }
  // (sitting already, on the ground: he only looks round at them)
  if (acts?.name === 'village' && c.phase === CHAIR_PHASE.sulks) return { ...play('sulk', loop('sulk', Math.max(0, t - SULKS) + acts.t)), ...faced(acts.t) };
  if (acts?.name === 'village') {
    const s = acts.t - VILLAGE.up, up = clips['get-up']?.duration ?? 1.8;
    if (s < 0) return play('kick', loop('kick', t - CHAIR.falls), 0, by);
    if (s < up) return gets(s);
    const { glance, stoop } = faced(acts.t);
    return { ...play('idle', loop('idle', s - up)), glance, stoop: 0.12 * ramp(up, up + 0.4, s) + stoop };
  }
  if (c.phase === CHAIR_PHASE.down) {
    const lift = c.lift + (c.lift ? alpha / 60 : 0);
    if (lift) return play('picked-up', lift, 0, by);
    return t < CHAIR.falls ? play('tip', t, high, by) : play('kick', loop('kick', t - CHAIR.falls), 0, by);
  }
  if (c.phase === CHAIR_PHASE.afoot) return t < CHAIR.stands ? gets(t) : null;
  return t < SULKS ? play('sulk-down', t) : play('sulk', loop('sulk', t - SULKS));
}

export class ChairView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly chair = new THREE.Group();
  private readonly broken = new THREE.Group();
  private readonly poles = new THREE.Group();
  private readonly ham = new THREE.Group();
  private was: [number, number] = [0, 0];
  private moves = 0; private slipped = false;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'the-chair';
    for (const [url, into] of [[chairUrl, this.chair], [brokenUrl, this.broken], [poleUrl, this.poles], [hamUrl, this.ham]] as const) void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((o) => { const m = o as THREE.Mesh; o.raycast = () => {}; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } });
      // (made facing +z: here all of it lies along +x, the way he faces)
      const one = scene; one.rotation.y = Math.PI / 2; into.add(one);
      if (into === this.poles) { const other = one.clone(); one.position.z = -POLES.off; other.position.z = POLES.off; into.scale.x = POLES.long; into.add(other); }
    }).catch((e) => console.warn('no armchair', e));
    this.group.add(this.chair, this.broken, this.poles, this.ham);
  }

  sync(w: World, alpha: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, hands: (i: number) => readonly THREE.Vector3[] | null | undefined, more = 0): void {
    if (!this.group.parent) this.parent.add(this.group);
    const c = chairNow(w)!, carried = c.chief >= 0 && (c.phase === CHAIR_PHASE.borne || c.phase === CHAIR_PHASE.flees), [x, y] = carried ? at(c.chief) : [c.x, c.y], acts = acting(w, more), { over, up } = stands(c, alpha, acts);
    const went = Math.hypot(x - this.was[0], y - this.was[1]); this.was = [x, y];
    this.moves += ((carried && went > 0.004 ? 1 : 0) - this.moves) * 0.12;
    const { roll, bob } = jolt(c, alpha, this.moves), hangs = acts?.name === 'hangs' ? acts.t : -1, a = turned(c, acts) * Math.PI * 2;
    this.group.position.copy(ground(x, y)); this.group.rotation.set(0, -a, 0);
    // (over by its left side as he is flung out to the right, and in pieces once nobody will ever carry it again)
    const tilt = over * Math.PI * 0.48, gone = c.phase === CHAIR_PHASE.afoot || c.phase === CHAIR_PHASE.sulks;
    // (hung there with nobody to hold it, it leans as he looks, and one pole goes ahead of the rest)
    if (c.phase !== CHAIR_PHASE.down || c.lift) this.slipped = false; else if (hangs > HANGS.pole) this.slipped = true;
    const lean = hangs < 0 ? 0 : (1 - over) * (-HANGS.leans * ramp(HANGS.pole, HANGS.pole + 0.5, hangs) + 0.03 * Math.sin(hangs * 5)), falls = up * HIGH, pole = this.poles.children[1];
    if (pole) { const s = Math.max(0, hangs - HANGS.pole), drop = !this.slipped ? 0 : hangs < 0 ? falls : Math.min(falls, 9 * s * s); pole.position.y = -drop; pole.rotation.z = 0.3 * Math.sin(Math.PI * Math.min(1, drop / Math.max(0.01, falls))); }
    this.chair.visible = !gone; this.broken.visible = gone;
    this.chair.position.set(0, up * (HIGH + POLE) + bob + Math.sin(tilt) * EDGE, -(EDGE - Math.cos(tilt) * EDGE)); this.chair.rotation.set(-tilt + roll + lean, 0, 0);
    this.poles.position.set(0, up * HIGH + bob + POLE * (1 - up), 0); this.poles.rotation.set(roll, over * 0.35, 0);
    // (the next ham, in his right hand until it leaves it)
    const hand = c.aim >= 0 && c.chief >= 0 ? hands(c.chief)?.[1] : undefined;
    this.ham.visible = !!hand; if (hand) { this.group.updateMatrixWorld(); this.ham.position.copy(this.group.worldToLocal(hand.clone())); }
  }

  hide(): void { this.group.removeFromParent(); }
}
