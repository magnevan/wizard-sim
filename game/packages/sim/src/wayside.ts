/**
 * The hurt on the road up from the infirmary (docs/explorations/2026-12-22-flow-after-the-yard.md, "The road up"): they
 * couldn't reach the camp. One sits on the bench of the ledge half way up the cliff, two hold each other up at the foot
 * of the ramp. None is sinking and nobody asks: you heal them as you pass, or you pass. Mended, they stand on their own
 * feet, look at whoever healed them, and thank them in one line (talk.ts).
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
  /** On the bench beside where they stand, u from there to its seat; or leaning on their neighbour, which way along x. */
  readonly seat?: readonly [number, number];
  readonly lean?: -1 | 1;
}

export const WAYSIDE: readonly Wayfarer[] = [
  { id: 'bench', name: 'Osric', model: 'young-soldier', at: [82.7, -65], face: 0.25, seat: [-0.8, 0] },
  { id: 'pair-0', name: 'Ilse', model: 'wounded2', at: [128.3, -63.4], face: 0.25, lean: 1 },
  { id: 'pair-1', name: 'Penn', model: 'wounded', at: [129.7, -63.4], face: 0.25, lean: -1 },
];

export const WAY = {
  /** The share of their health they have, and the share at which they are well again. */
  hurt: 0.4, safe: 0.8,
  /** u from a wizard at which their body comes into the world, off the screen, and at which it leaves it. */
  near: 45, leave: 55,
  /** s they look at whoever healed them. */
  thanks: 6,
  /** The most a hit pushes one (u/s). */
  nudge: 3,
  /** How far (u) one can be pushed from their place, hurt and mended. */
  hold: 0.05, give: 0.8,
  /** The body of the one on the bench, while he sits (u): it takes in the seat he is drawn on, so a beam aimed at him there finds him. */
  seatR: 1.2,
} as const;

/** The state they add to w.inf: per wayfarer their body or -1, health, ticks since they were mended (0: hurt), and the seat that healed them last. */
export const newWayside = () => ({
  waySlot: new Int16Array(WAYSIDE.length).fill(-1), wayHealth: new Float64Array(WAYSIDE.length),
  wayT: new Int32Array(WAYSIDE.length), wayBy: new Int8Array(WAYSIDE.length).fill(-1),
});

/** Which wayfarer body i is, or -1. */
export const wayfarerOf = (w: World, i: number): number => (w.inf && w.bodies.kind[i] === KIND.ally ? w.inf.waySlot.indexOf(i) : -1);
/** A blade only nudges one; healing hands heal them (Mode.struck). */
export const wayfarerStruck = (w: World, _src: number, t: number, o: Blow): 'nudge' | undefined => (wayfarerOf(w, t) >= 0 && !o.p?.heal ? 'nudge' : undefined);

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
    const p = WAYSIDE[k], x = well.x + p.at[0], y = well.y + p.at[1], d = nearestWizard(w, x, y);
    let i = inf.waySlot[k];
    if (i >= 0 && d > WAY.leave) { b.kind[i] = KIND.none; inf.waySlot[k] = -1; continue; }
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
    const by = inf.wayBy[k];
    if (inf.wayT[k] && by >= 0 && w.seats.active[by] && inf.wayT[k] < T(WAY.thanks)) b.face[i] = atan2Turns(b.y[by] - b.y[i], b.x[by] - b.x[i]);
    else if (!inf.wayT[k]) b.face[i] = p.face;
  }
}

/** Last in the step: who healed whom, now that all its healing is known, and each held to their place, whatever shoved them (or the bench, which the one on it overlaps). */
export function lateWayside(w: World): void {
  const inf = w.inf!, b = w.bodies, well = infirmaryWell(w.def);
  for (let k = 0; well && k < WAYSIDE.length; k++) {
    const i = inf.waySlot[k];
    if (i < 0) continue;
    const x = well.x + WAYSIDE[k].at[0], y = well.y + WAYSIDE[k].at[1], dx = b.x[i] - x, dy = b.y[i] - y, off = len(dx, dy), most = inf.wayT[k] ? WAY.give : WAY.hold;
    if (off > most) { b.x[i] = x + dx * most / off; b.y[i] = y + dy * most / off; }
  }
  for (const e of w.events) {
    if (e.kind !== 'heal' || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || e.who < MAX_SEATS) continue;
    const k = inf.waySlot.indexOf(e.who);
    if (k >= 0) inf.wayBy[k] = e.src;
  }
}

/** Was the last of these wayfarers (their places in WAYSIDE) mended within the last second? Their line is due. */
export function justMended(w: World, ...who: number[]): boolean {
  let last = Infinity;
  for (const k of who) last = Math.min(last, w.inf ? w.inf.wayT[k] : 0);
  return last > 0 && last < T(1);
}
