/**
 * The hurt on the road up from the infirmary (docs/explorations/2026-12-22-flow-after-the-yard.md, "The road up"): they
 * couldn't reach the camp. One sits on the bench of the ledge half way up the cliff, at the foot of the ramp one holds
 * the other up. None is sinking. Each calls out once as they come into view (talk.ts callFor); you heal them as you pass, or you pass. Mended, they stand on their own
 * feet, look at whoever healed them, thank them (talk.ts), and set off down to the camp. The two hold on to
 * each other till both are well, and go together, at a run: there is work for them at the camp. Once nobody can see them, whoever is well is gone for good.
 *
 * They wait only in the one world, once the well is free: before that nobody has anything to give them. Their bodies are
 * there while a wizard is near; how they are stays in w.inf. Blades only nudge them, as they do the hurt at the well
 * (patients.ts), and they are not among those kept as saved. why: code/2026-12-22-patients-in-the-sim
 */
import { ARCH, ARCHETYPES } from './archetypes';
import type { Blow } from './blows';
import { T } from './config';
import { len } from './geom';
import { infirmaryWell, wellFree } from './infirmary';
import { PATIENT } from './patients';
import { spawnAlly } from './spawn';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, type World } from './world';

/** Someone hurt by the road. A place in the list is a slot in the world's state. The names are placeholders. */
export interface Wayfarer {
  readonly id: string;
  readonly name: string;
  /** The live model they are drawn with (client view3d/wayside.ts). */
  readonly model: string;
  /** Where they are, u from the well, and which way they face (turns) while hurt. */
  readonly at: readonly [number, number];
  readonly face: number;
  /** On the bench beside where they stand, u from there to its seat; or one of a pair, which way along x their neighbour is, and the clip they hold on to each other in. */
  readonly seat?: readonly [number, number];
  readonly lean?: -1 | 1;
  readonly holds?: string;
  /** Who they stay with (a place in the list), and which of DOWN's points they walk to first. */
  readonly with?: number;
  readonly from: number;
}

// (the pair stand as far apart as their moves were made for: tools/sprites-3d/pair_moves.py)
// (he sits along the bench, facing west, with his bad leg up on it: the parapet hides whatever is in front: tools/sprites-3d/bench_moves.py)
export const WAYSIDE: readonly Wayfarer[] = [
  { id: 'bench', name: 'Osric', model: 'young-soldier', at: [82.7, -65], face: 0.5, seat: [-1, 0.1], from: 0 },
  { id: 'pair-0', name: 'Ilse', model: 'wounded2', at: [128.53, -63.4], face: 0.25, lean: 1, holds: 'holds', with: 2, from: 3 },
  { id: 'pair-1', name: 'Penn', model: 'wounded', at: [129.47, -63.4], face: 0.25, lean: -1, holds: 'held', with: 1, from: 3 },
];

/** The way down to the camp, u from the well: off the ledge, down the ramp, along the shore, and in by the east road. */
export const DOWN: readonly (readonly [number, number])[] = [
  [87, -66], [118, -66], [124, -64], [126, -55], [125, -43], [117, -35], [109, -27], [103, -19], [103, 5], [103, 29], [101, 37], [92, 35], [48, 35], [30, 34], [22, 26],
];

export const WAY = {
  /** The share of their health they have, and the share at which they are well again. */
  hurt: 0.4, safe: 0.8,
  /** u from a wizard at which their body comes into the world, off the screen, and at which it leaves it. */
  near: 45, leave: 55,
  /** s they look at whoever healed them, before they set off. */
  thanks: 4.2,
  /** s more the pair stay, so that she can point the way on as they say they are off, and where she points (turns: up the road, west of them). */
  points: 1.5, up: 0.5,
  /** The share of their pace they run down at, how near a point of the way counts as there (u), and s before they make for the next all the same. */
  run: 1.7, there: 1.5, patience: 30,
  /** The most a hit pushes one (u/s). */
  nudge: 3,
  /** How far (u) one can be pushed from their place, hurt and mended. */
  hold: 0.05, give: 0.8,
  /** The body of the one on the bench, while he sits (u): it takes in the seat he is drawn on, so a beam aimed at him there finds him. */
  seatR: 1.4,
} as const;

/** The state they add to w.inf: per wayfarer their body or -1, health, ticks since they were mended (0: hurt), the seat that healed them last, how many of DOWN's points they have passed (GONE: out of the world) and ticks on the way to the next. Per seat: has it healed one of the hurt yet, here or in the camp? */
export const newWayside = () => ({
  waySlot: new Int16Array(WAYSIDE.length).fill(-1), wayHealth: new Float64Array(WAYSIDE.length),
  wayT: new Int32Array(WAYSIDE.length), wayBy: new Int8Array(WAYSIDE.length).fill(-1),
  wayLeg: new Uint8Array(WAYSIDE.length), wayLegT: new Int32Array(WAYSIDE.length),
  hasHealed: new Uint8Array(MAX_SEATS),
});
const GONE = 255;

/** Which wayfarer body i is, or -1. */
export const wayfarerOf = (w: World, i: number): number => (w.inf && w.bodies.kind[i] === KIND.ally ? w.inf.waySlot.indexOf(i) : -1);
/** A blade only nudges one; healing hands heal them (Mode.struck). */
export const wayfarerStruck = (w: World, _src: number, t: number, o: Blow): 'nudge' | undefined => (wayfarerOf(w, t) >= 0 && !o.p?.heal ? 'nudge' : undefined);

/** Ticks since wayfarer k was well, and whoever they stay with (0: not yet). */
export const wellSince = (w: World, k: number): number => Math.min(w.inf!.wayT[k], w.inf!.wayT[WAYSIDE[k].with ?? k]);
/** s after they are well that wayfarer k runs: the pair stay to point the way on first. */
const offAfter = (k: number): number => WAY.thanks + (WAYSIDE[k].holds ? WAY.points : 0);
/** Is wayfarer k on the way down? */
export const setOff = (w: World, k: number): boolean => wellSince(w, k) >= T(offAfter(k));
/** Stands wayfarer body i where it is: hurt, or not yet on the way (Mode.planted)? */
export const wayfarerStays = (w: World, i: number): boolean => { const k = wayfarerOf(w, i); return k >= 0 && !setOff(w, k); };
/** The point wayfarer k walks to, u from the well; the two of a pair keep side by side. */
function wayfarerNext(w: World, k: number): readonly [number, number] {
  const [x, y] = DOWN[Math.min(DOWN.length - 1, WAYSIDE[k].from + w.inf!.wayLeg[k])];
  return [x - 0.7 * (WAYSIDE[k].lean ?? 0), y];
}
/** Where wayfarer body i walks to now (EnemyRules.allyPost), or undefined to stay where it is. */
export function wayfarerPost(w: World, i: number): [number, number] | undefined {
  const k = wayfarerOf(w, i), well = infirmaryWell(w.def);
  if (k < 0 || !well || !setOff(w, k)) return undefined;
  const [x, y] = wayfarerNext(w, k);
  return [well.x + x, well.y + y];
}
/** Can a wizard have (x, y) on their screen? */
export function onScreen(w: World, x: number, y: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.abs(w.bodies.x[s] - x) < PATIENT.offX && Math.abs(w.bodies.y[s] - y) < PATIENT.offY) return true;
  return false;
}
/** Can a wizard have wayfarer k's body on their screen? */
const seen = (w: World, k: number): boolean => { const i = w.inf!.waySlot[k]; return i >= 0 && onScreen(w, w.bodies.x[i], w.bodies.y[i]); };

/** The nearest active wizard to (x, y), in u. */
function nearestWizard(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

/** Each tick, before nav and the enemies, in the one world (the infirmary's own room ends before the road up). */
export function tickWayside(w: World): void {
  const well = infirmaryWell(w.def);
  if (!well || !wellFree(w)) return;
  const inf = w.inf!, b = w.bodies;
  for (let k = 0; k < WAYSIDE.length; k++) {
    if (inf.wayLeg[k] === GONE) continue;
    const p = WAYSIDE[k], x = well.x + p.at[0], y = well.y + p.at[1], d = nearestWizard(w, x, y);
    let i = inf.waySlot[k];
    if (wellSince(w, k) > T(1) && !seen(w, k) && !seen(w, p.with ?? k)) { // well, and out of sight, with whoever they stay with
      for (const j of [k, p.with ?? k]) {
        if (inf.waySlot[j] >= 0) b.kind[inf.waySlot[j]] = KIND.none;
        inf.waySlot[j] = -1; inf.wayLeg[j] = GONE;
      }
      continue;
    }
    if (i >= 0 && !setOff(w, k) && d > WAY.leave) { b.kind[i] = KIND.none; inf.waySlot[k] = -1; continue; }
    if (i < 0) {
      if (d > WAY.near) continue;
      i = spawnAlly(w, ARCH.patient, x, y, { face: p.face });
      if (i < 0) continue; // no room: tried again next tick
      if (!inf.wayHealth[k]) inf.wayHealth[k] = b.maxHp[i] * WAY.hurt;
      b.hp[i] = inf.wayHealth[k];
      inf.waySlot[k] = i;
    }
    const kn = len(b.kx[i], b.ky[i]);
    if (kn > WAY.nudge) { b.kx[i] *= WAY.nudge / kn; b.ky[i] *= WAY.nudge / kn; }
    if (!inf.wayT[k] && b.hp[i] >= WAY.safe * b.maxHp[i]) { b.hp[i] = b.maxHp[i]; inf.wayT[k] = 1; }
    else if (inf.wayT[k] && inf.wayT[k] < T(60)) inf.wayT[k]++;
    inf.wayHealth[k] = b.hp[i];
    b.r[i] = p.seat && !inf.wayT[k] ? WAY.seatR : ARCHETYPES[ARCH.patient].radius;
    if (setOff(w, k)) {
      b.speedMult[i] = WAY.run;
      const [nx, ny] = wayfarerNext(w, k);
      if (len(b.x[i] - well.x - nx, b.y[i] - well.y - ny) < WAY.there || ++inf.wayLegT[k] > T(WAY.patience)) {
        inf.wayLegT[k] = 0;
        if (p.from + inf.wayLeg[k] < DOWN.length - 1) inf.wayLeg[k]++;
      }
      continue;
    }
    const by = inf.wayBy[k];
    if (wellSince(w, k) && by >= 0 && w.seats.active[by]) b.face[i] = atan2Turns(b.y[by] - b.y[i], b.x[by] - b.x[i]);
    else if (!inf.wayT[k]) b.face[i] = p.face;
  }
}

/** Last in the step: who healed whom, now that all its healing is known, and each held to their place, whatever shoved them (or the bench, which the one on it overlaps). */
export function lateWayside(w: World): void {
  const inf = w.inf!, b = w.bodies, well = infirmaryWell(w.def);
  for (let k = 0; well && k < WAYSIDE.length; k++) {
    const i = inf.waySlot[k];
    if (i < 0 || setOff(w, k)) continue;
    const x = well.x + WAYSIDE[k].at[0], y = well.y + WAYSIDE[k].at[1], dx = b.x[i] - x, dy = b.y[i] - y, off = len(dx, dy), most = inf.wayT[k] ? WAY.give : WAY.hold;
    if (off > most) { b.x[i] = x + dx * most / off; b.y[i] = y + dy * most / off; }
  }
  for (let s = 0; s < MAX_SEATS; s++) if (!w.seats.active[s]) inf.hasHealed[s] = 0; // whoever takes the seat next is new to it
  for (const e of w.events) {
    if (e.kind !== 'heal' || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || e.who < MAX_SEATS) continue;
    const k = inf.waySlot.indexOf(e.who);
    if (k >= 0 || inf.slot.includes(e.who) || inf.campSlot.includes(e.who)) inf.hasHealed[e.src] = 1; // (a spell of Life that touches a goblin says the same)
    if (k >= 0) inf.wayBy[k] = e.src;
  }
}

/** s after they are well that they say where they are off to. */
const OFF_AT = 2.9;
/** How long, in ticks, wayfarer k has stood since saying where they are off to, or -1: not saying it, or gone. */
export const pointing = (w: World, k: number): number => {
  const t = w.inf ? wellSince(w, k) - T(OFF_AT) : -1;
  return t >= 0 && !setOff(w, k) ? t : -1;
};
/** Ticks till wayfarer k, who is pointing, runs. */
export const pointLeft = (w: World, k: number): number => T(offAfter(k)) - wellSince(w, k);
/** Is wayfarer k about to set off? Their word on where to is due. */
export const settingOff = (w: World, k: number): boolean => { const t = w.inf ? wellSince(w, k) : 0; return t >= T(OFF_AT) && t < T(OFF_AT + 1); };
/** Was wayfarer k, and whoever they stay with, all well within the last second? Their line is due. */
export const justWell = (w: World, k: number): boolean => { const t = w.inf ? wellSince(w, k) : 0; return t > 0 && t < T(1); };
