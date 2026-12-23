/**
 * The infirmary's camp: whoever lay hurt there before the well came free (docs/decisions/design/2026-12-22-heal-the-whole-camp.md).
 * Where they lie decides which cast is right; a prompt only names its keys, once for each wizard (castHint).
 *
 *   BRAM    alone on his stretcher in the open (patients-roster.ts OLD): one Life's beam mends him.
 *   ROWS    three tents with people on their cots: one Life's spring mends a row while you walk on. The tent's beds are
 *           joined, so once its line is lit a spring that touches one of them reaches the whole row (springReaches).
 *   CROWD   three who can still walk. Once a row is on the mend they limp up and stand round a wizard: one ring.
 *
 * A wizard with nothing to do is pointed to a row nobody is at (campCall). Then the hurt from the road come (patients.ts),
 * once half the camp is well. Whoever is left behind is mended slowly by the well's light (WELL_MENDS): nobody is lost.
 *
 * They are ally bodies while a wizard is near the well; how they are stays in w.inf. A cot stops a beam, so a sleeper's
 * body is at the foot of theirs, wide enough to take in the bed they are drawn on. why: code/2026-12-22-the-camp-in-the-sim
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { IS, infirmaryWell, lineLit, wellFree } from './infirmary';
import type { Post } from './mode';
import { OLD } from './patients-roster';
import { PATIENT, PT, goingNow, isPatient } from './patients';
import { spawnAlly } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { CAST_ID, KIND, MAX_SEATS, QUEUE_MAX, ZONE, alive, normalHp, runeMax, type World } from './world';

/** The tents with a row of the hurt, in the order the way through the camp meets them, and the line that lights each. */
export const ROWS = [
  { tent: 'w1', line: 'greenhouse' },
  { tent: 'w2', line: 'greenhouse' },
  { tent: 'e2', line: 'tents-e' },
] as const;
/** The crowd's place after the rows. */
export const CROWD = ROWS.length;

export interface Sleeper {
  /** The model they are drawn with, look and all (client view3d/camp.ts). */
  readonly model: string;
  /** A place in ROWS, or CROWD. */
  readonly row: number;
  /** u from the well: where their body is. */
  readonly at: readonly [number, number];
  /** The way they face there (turns): a sleeper's feet point that way. */
  readonly face: number;
  /** Their cot's id in the kit scene, and the middle of it, u from the well. */
  readonly cot?: string;
  readonly bed?: readonly [number, number];
  /** Mended, this one gets to their feet; the others sit up where they are. */
  readonly stands?: boolean;
}

export const CAMP_IS = {
  /** The share of their health a sleeper has, and one of the crowd. */
  rowHp: 0.4, crowdHp: 0.62,
  /** u from the middle of a cot to the sleeper's body, and its size: it takes in the lower half of the bed. */
  foot: 2.4, bodyR: 1.3,
  /** s the well's light takes to mend whoever is left behind, once the road up is open. */
  wellMends: 60,
  /** s after the well is free that the crowd come whatever has been done. */
  crowdLatest: 24,
  /** u from the wizard they stand round, and further from the well than this they don't follow. */
  round: 1.7, follow: 38,
  /** s one of the crowd takes to get to their feet: mended where they sat, campT counts up to 0 over it. */
  getUp: 1.5,
  /** s they look at whoever mended them. */
  thanks: 5,
  /** s a wizard has healed nobody before they are pointed to somebody, and u from a group that counts as being at it. */
  idle: 4, at: 8,
  /** u within which a prompt shows: by Bram, by a row's nearest bed, by the crowd. */
  nearBram: 18, nearRow: 11, nearCrowd: 4,
  /** Below this share of their health, with nobody hurt within `alone` u and the road up open (at the well the one Life is for the hurt), a wizard is shown how to heal themselves. */
  self: 0.6, alone: 15,
  /** u along the road out, and off its middle, past which a wizard is heading east. */
  east: 24, wide: 7,
} as const;

const bed = (row: number, n: number, x: number, y: number, turn: number, model: string, stands = false): Sleeper => {
  const t = turn / 360, fx = -sinTurns(t), fy = cosTurns(t);
  return { model, row, cot: `cot-${ROWS[row].tent}-${n}`, bed: [x, y], at: [x + fx * CAMP_IS.foot, y + fy * CAMP_IS.foot], face: 0.25 + t, stands };
};
const walker = (x: number, y: number, model: string): Sleeper => ({ model, row: CROWD, at: [x, y], face: 0.25 });

/** Everybody hurt in the camp but Bram. A place in the list is a slot in the world's state. A test holds the beds to the kit scene's cots. */
export const CAMP: readonly Sleeper[] = [
  bed(0, 1, -32.54, -0.62, -12, 'wounded'), bed(0, 2, -29.02, -1.36, -12, 'wounded2~cot-c'), bed(0, 3, -25.92, -2.02, -12, 'wounded~cot-a', true), bed(0, 4, -23.28, -2.58, -12, 'wounded2~cot-d'),
  bed(1, 2, -28.14, 14.56, 9, 'wounded~cot-b', true), bed(1, 3, -25.02, 15.06, 9, 'wounded2'), bed(1, 4, -22.36, 15.48, 9, 'wounded'),
  bed(2, 1, 24.24, 15.06, -7, 'wounded~cot-a'), bed(2, 2, 27.8, 14.62, -7, 'wounded2~cot-d', true), bed(2, 3, 30.94, 14.22, -7, 'wounded~cot-b'),
  walker(-15.4, 12.8, 'wounded~perrin'), walker(-13.2, 13.7, 'wounded2~anselm'), walker(-16.2, 14.9, 'young-soldier~bette'),
];
const IN_ROW = [...ROWS.map((_, r) => r), CROWD].map((r) => CAMP.flatMap((s, k) => (s.row === r ? [k] : [])));
/** The middle of each group, u from the well. */
const MIDDLE = IN_ROW.map((ks): readonly [number, number] => [ks.reduce((n, k) => n + CAMP[k].at[0], 0) / ks.length, ks.reduce((n, k) => n + CAMP[k].at[1], 0) / ks.length]);

/** w.inf.campPhase: hurt where they lie or sit, on their way to a wizard or round them (the crowd), or well. */
export const CP = { hurt: 0, round: 1, well: 2 } as const;
/** What a wizard has done once, and so isn't shown again: w.inf.taught's bits. */
export const TAUGHT = { beam: 1, spring: 2, ring: 4, self: 8 } as const;
export type Taught = keyof typeof TAUGHT;
/** w.inf.taught's bit for a wizard who has cast the palm at the crowd: the ring's prompt then shows where the cursor goes. */
const RING_MISSED = 16;
export const ringMissed = (w: World, s: number): boolean => !!w.inf && (w.inf.taught[s] & RING_MISSED) !== 0;

/** The state the camp adds to w.inf: per sleeper their body or -1, CP, ticks in it, ticks they still count as being healed, health, and the seat that healed them last; the seat the crowd are round, or -1; per seat, TAUGHT's bits and the ticks since it last healed somebody. */
export const newCamp = () => ({
  campSlot: new Int16Array(CAMP.length).fill(-1), campPhase: new Uint8Array(CAMP.length), campT: new Int32Array(CAMP.length), campHeldT: new Int32Array(CAMP.length),
  campHealth: Float64Array.from(CAMP, (s) => ARCHETYPES[ARCH.patient].hp * (s.row === CROWD ? CAMP_IS.crowdHp : CAMP_IS.rowHp)),
  campBy: new Int8Array(CAMP.length).fill(-1), crowdOf: new Int8Array(1).fill(-1),
  taught: new Uint8Array(MAX_SEATS), idleT: new Int32Array(MAX_SEATS),
});

/** Which sleeper body i is, or -1. */
export const sleeperOf = (w: World, i: number): number => (w.inf && w.bodies.kind[i] === KIND.ally ? w.inf.campSlot.indexOf(i) : -1);
const hurt = (w: World, k: number): boolean => w.inf!.campPhase[k] !== CP.well;
/** How many of group r are still hurt. */
const left = (w: World, r: number): number => IN_ROW[r].reduce((n, k) => n + (hurt(w, k) ? 1 : 0), 0);
/** Is any of the crowd in phase ph (CP)? */
const inCrowd = (w: World, ph: number): boolean => IN_ROW[CROWD].some((k) => w.inf!.campPhase[k] === ph);
/** How many of the camp are well, Bram too, and how many there are. */
export const campWell = (w: World): number => CAMP.reduce((n, _, k) => n + (hurt(w, k) ? 0 : 1), w.inf!.phase[OLD] === PT.safe ? 1 : 0);
export const CAMP_SIZE = CAMP.length + 1;
/** Is somebody in group r being healed now? */
export const rowTended = (w: World, r: number): boolean => IN_ROW[r].some((k) => w.inf!.campHeldT[k] > 0);
/** Has the row's tent got its light? */
export const rowLit = (w: World, r: number): boolean => r < ROWS.length && lineLit(w, ROWS[r].line);

/** Does nobody walking into body i shove it (Mode.planted): everyone but the crowd on their feet? */
export const sleeperStays = (w: World, i: number): boolean => { const k = sleeperOf(w, i); return k >= 0 && (CAMP[k].row !== CROWD || w.inf!.campPhase[k] === CP.hurt); };

/** Is body i one of the crowd on their feet, who stand close round a wizard and are never to hold them there (Mode.givesWay)? */
export const crowdGives = (w: World, i: number): boolean => { const k = sleeperOf(w, i); return k >= 0 && !sleeperStays(w, i); };

/** The bodies of the crowd still hurt and on their way to a wizard or round them. */
export const crowdBodies = (w: World): number[] => (w.inf ? IN_ROW[CROWD].flatMap((k) => (w.inf!.campPhase[k] === CP.round && w.inf!.campSlot[k] >= 0 ? [w.inf!.campSlot[k]] : [])) : []);

/** Where a healing spring of radius r at (x, y) reaches sleeper k: in its circle, or in a lit row of which it touches any bed. */
function reaches(w: World, k: number, x: number, y: number, r: number): boolean {
  const well = infirmaryWell(w.def)!, b = w.bodies, row = CAMP[k].row;
  const inside = (j: number): boolean => { const i = w.inf!.campSlot[j]; return i >= 0 && len(b.x[i] - x, b.y[i] - y) <= r + b.r[i]; };
  if (inside(k)) return true;
  if (!rowLit(w, row) || len(MIDDLE[row][0] + well.x - x, MIDDLE[row][1] + well.y - y) > r + 12) return false;
  return IN_ROW[row].some(inside);
}
/** Does the healing spring in zone slot z reach body i past its own circle (Mode.zoneReaches)? */
export function springReaches(w: World, z: number, i: number): boolean {
  if (w.zones.type[z] !== ZONE.spring) return false;
  const k = sleeperOf(w, i);
  return k >= 0 && reaches(w, k, w.zones.x[z], w.zones.y[z], w.zones.r[z]);
}
/** Whoever hurt a spring of radius r put at (x, y) would heal, wizards too, for the one about to place it. */
export function springFinds(w: World, x: number, y: number, r: number): number[] {
  const out: number[] = [], b = w.bodies;
  if (!w.inf) return out;
  for (let k = 0; k < CAMP.length; k++) if (w.inf.campSlot[k] >= 0 && hurt(w, k) && reaches(w, k, x, y, r)) out.push(w.inf.campSlot[k]);
  const inside = (i: number): boolean => b.hp[i] < b.maxHp[i] && len(b.x[i] - x, b.y[i] - y) <= r + b.r[i];
  for (const i of w.inf.slot) if (i >= 0 && isPatient(w, i) && inside(i)) out.push(i);
  for (const i of w.inf.waySlot) if (i >= 0 && inside(i)) out.push(i);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && inside(s)) out.push(s);
  return out;
}

/** Where one of the crowd stands round their wizard: spread over the side they came from. */
const ROUND = [0.42, 0.25, 0.08];
/** Where sleeper body i walks to now (EnemyRules.allyPost), or undefined to stay. */
export function campPost(w: World, i: number): Post | undefined {
  const k = sleeperOf(w, i), inf = w.inf;
  if (k < 0 || !inf || CAMP[k].row !== CROWD) return undefined;
  const s = inf.crowdOf[0];
  // while one from the road is sinking they wait where they are: round a wizard they would stand in the beam's way
  if (inf.campPhase[k] !== CP.round || s < 0 || inf.phase.some((_, q) => goingNow(w, q))) return undefined;
  const a = ROUND[IN_ROW[CROWD].indexOf(k)];
  return [w.bodies.x[s] + cosTurns(a) * CAMP_IS.round, w.bodies.y[s] + sinTurns(a) * CAMP_IS.round, s];
}

/** The seat the crowd make for: the one they have while it stays by the camp, else the nearest there. */
function crowdSeat(w: World, x: number, y: number): number {
  const b = w.bodies, near = (s: number) => !!w.seats.active[s] && alive(w, s) && len(b.x[s] - x, b.y[s] - y) < CAMP_IS.follow;
  const had = w.inf!.crowdOf[0];
  if (had >= 0 && near(had)) return had;
  let best = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    const l = len(b.x[s] - x - MIDDLE[CROWD][0], b.y[s] - y - MIDDLE[CROWD][1]);
    if (near(s) && l < d) { d = l; best = s; }
  }
  return best;
}

/** Each tick after the patients (patients.ts), whose `here` it is: is a wizard near enough to the well for bodies? */
export function tickCamp(w: World, here: boolean): void {
  const inf = w.inf!, b = w.bodies, well = infirmaryWell(w.def)!, full = ARCHETYPES[ARCH.patient].hp;
  workAdd('camp', CAMP.length);
  const free = wellFree(w), slow = inf.state[IS.road] ? full / T(CAMP_IS.wellMends) : 0;
  if (free && inCrowd(w, CP.hurt)) {
    const begun = ROWS.findIndex((_, r) => left(w, r) * 2 <= IN_ROW[r].length || IN_ROW[r].filter((k) => inf.campHeldT[k] > 0).length >= 2);
    if (begun >= 0 || inf.state[IS.free] >= T(CAMP_IS.crowdLatest)) {
      if (begun >= 0) inf.crowdOf[0] = inf.campBy[IN_ROW[begun].find((k) => inf.campBy[k] >= 0) ?? 0];
      for (const k of IN_ROW[CROWD]) if (hurt(w, k)) { inf.campPhase[k] = CP.round; inf.campT[k] = 0; }
    }
  }
  if (here && free) { if (inCrowd(w, CP.round)) inf.crowdOf[0] = crowdSeat(w, well.x, well.y); }
  for (let k = 0; k < CAMP.length; k++) {
    const p = CAMP[k];
    let i = inf.campSlot[k];
    if (hurt(w, k) && slow) { inf.campHealth[k] = Math.min(full, inf.campHealth[k] + slow); if (i >= 0) b.hp[i] = Math.min(b.maxHp[i], b.hp[i] + slow); }
    if (!here) {
      if (i >= 0) { b.kind[i] = KIND.none; inf.campSlot[k] = -1; }
      continue;
    }
    if (i < 0) {
      i = spawnAlly(w, ARCH.patient, well.x + p.at[0], well.y + p.at[1], { face: p.face });
      if (i < 0) continue; // no room: tried again next tick
      b.hp[i] = inf.campHealth[k];
      inf.campSlot[k] = i;
    }
    if (inf.campT[k] < T(60)) inf.campT[k]++;
    const kn = len(b.kx[i], b.ky[i]);
    if (kn > PATIENT.nudge) { b.kx[i] *= PATIENT.nudge / kn; b.ky[i] *= PATIENT.nudge / kn; }
    const by = inf.campBy[k];
    if (b.hp[i] > inf.campHealth[k] + 1e-9) inf.campHeldT[k] = T(PATIENT.held + 0.3); else if (inf.campHeldT[k] > 0) inf.campHeldT[k]--;
    if (hurt(w, k) && b.hp[i] >= PATIENT.safe * b.maxHp[i]) {
      inf.campT[k] = p.row === CROWD && inf.campPhase[k] === CP.hurt ? -T(CAMP_IS.getUp) : 0;
      inf.campPhase[k] = CP.well; b.hp[i] = b.maxHp[i];
    }
    inf.campHealth[k] = b.hp[i];
    b.r[i] = p.bed && hurt(w, k) ? CAMP_IS.bodyR : ARCHETYPES[ARCH.patient].radius;
    b.speedMult[i] = hurt(w, k) ? 1 : 0.5;
    if (p.row === CROWD ? inf.campPhase[k] === CP.hurt : hurt(w, k) || !p.stands) { b.face[i] = p.face; continue; }
    const s = hurt(w, k) ? inf.crowdOf[0] : inf.campT[k] < T(CAMP_IS.thanks) ? by : -1;
    if (s >= 0 && w.seats.active[s] && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < CAMP_IS.round + 0.6 + (hurt(w, k) ? 0 : 30)) b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]);
    else if (p.bed && !hurt(w, k)) { // then they bend to whoever lies next to them
      const next = IN_ROW[p.row].find((j) => j !== k && hurt(w, j)) ?? IN_ROW[p.row].find((j) => j !== k)!;
      b.face[i] = atan2Turns(CAMP[next].bed![1] - p.at[1], CAMP[next].bed![0] - p.at[0]);
    }
  }
}

/** Does a healing spring of seat s reach body i? */
function springOf(w: World, s: number, i: number): boolean {
  const z = w.zones;
  for (let q = 0; q < z.type.length; q++) if (z.owner[q] === s && springReaches(w, q, i)) return true;
  return false;
}

/** The camp as a save picked up past it finds it: everybody well. */
export function campSaved(w: World): void {
  const inf = w.inf!;
  inf.campPhase.fill(CP.well); inf.campT.fill(T(60)); inf.campHealth.fill(ARCHETYPES[ARCH.patient].hp);
}

/** Last in the step: who healed whom, what each wizard has now done once, and each sleeper held to their place whatever shoved them (or the cot they overlap). */
export function lateCamp(w: World): void {
  const inf = w.inf!, b = w.bodies, well = infirmaryWell(w.def);
  if (!well) return;
  for (let k = 0; k < CAMP.length; k++) {
    const i = inf.campSlot[k], [x, y] = CAMP[k].at;
    if (i < 0 || !sleeperStays(w, i)) continue;
    b.x[i] = well.x + x; b.y[i] = well.y + y;
  }
  const at = new Int32Array(MAX_SEATS); // by seat: how many of the rows a spring of its heals or it has just mended
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) { inf.taught[s] = inf.idleT[s] = 0; continue; } // whoever takes the seat next is new to it
    if (wellFree(w) && inf.idleT[s] < T(60)) inf.idleT[s]++;
  }
  for (const e of w.events) {
    if (e.kind !== 'heal' || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS) continue;
    if (e.who === e.src) { inf.taught[e.src] |= TAUGHT.self; continue; }
    const k = inf.campSlot.indexOf(e.who);
    if (k >= 0) { inf.campBy[k] = e.src; if (CAMP[k].row !== CROWD && springOf(w, e.src, e.who)) at[e.src]++; }
    if (k >= 0 || inf.slot.includes(e.who) || inf.waySlot.includes(e.who)) inf.idleT[e.src] = 0;
  }
  for (let k = 0; k < CAMP.length; k++) if (inf.campSlot[k] >= 0 && CAMP[k].row !== CROWD && !hurt(w, k) && !inf.campT[k] && inf.campBy[k] >= 0) at[inf.campBy[k]]++;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    if (at[s] >= 2) inf.taught[s] |= TAUGHT.spring;
  }
  // the ring is taught by casting it, not by whom it mended; the palm near the crowd is a miss at it
  for (const e of w.events) {
    const s = e.who;
    if (e.kind !== 'cast' || s < 0 || s >= MAX_SEATS || !castsLife(w, s)) continue;
    if (w.seats.castId[s] === CAST_ID.area) inf.taught[s] |= TAUGHT.ring;
    else if (w.seats.castId[s] === CAST_ID.conjure && inCrowd(w, CP.round) && toGroup(w, s, CROWD) < CAMP_IS.nearCrowd) inf.taught[s] |= RING_MISSED;
  }
  const bram = inf.phase[OLD] === PT.safe ? inf.by[OLD] : -1;
  if (bram >= 0 && w.seats.active[bram]) inf.taught[bram] |= TAUGHT.beam;
}

/** Is there Life in seat s's cast? */
function castsLife(w: World, s: number): boolean {
  for (let k = 0; k < w.seats.castLen[s]; k++) if (w.seats.castQueue[s * QUEUE_MAX + k] === EL.life) return true;
  return false;
}

/** Has the road's turn come: half the camp well, a while gone by since the well came free, or a wizard on their way east (`along`: how far up the road each is, and how far off it)? */
export function campDone(w: World, wait: number, along: (x: number, y: number) => readonly [number, number]): boolean {
  if (campWell(w) * 2 >= CAMP_SIZE || w.inf!.state[IS.free] >= T(wait)) return true;
  const well = infirmaryWell(w.def)!;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    const [d, off] = along(w.bodies.x[s] - well.x, w.bodies.y[s] - well.y);
    if (d > CAMP_IS.east && off < CAMP_IS.wide) return true;
  }
  return false;
}

/** u from seat s to the nearest of group r still hurt, or Infinity. */
function toGroup(w: World, s: number, r: number): number {
  const b = w.bodies;
  let d = Infinity;
  for (const k of IN_ROW[r]) { const i = w.inf!.campSlot[k]; if (i >= 0 && hurt(w, k)) d = Math.min(d, len(b.x[i] - b.x[s], b.y[i] - b.y[s])); }
  return d;
}
/** u from seat s to Bram while he is hurt, or Infinity. */
function toBram(w: World, s: number): number {
  const inf = w.inf!, i = inf.slot[OLD];
  if (i < 0 || inf.phase[OLD] !== PT.down) return Infinity;
  return len(w.bodies.x[i] - w.bodies.x[s], w.bodies.y[i] - w.bodies.y[s]);
}
/** Is anybody hurt within CAMP_IS.alone u of seat s? */
function hurtNear(w: World, s: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.ally && b.arch[i] === ARCH.patient && b.hp[i] < b.maxHp[i] && len(b.x[i] - b.x[s], b.y[i] - b.y[s]) < CAMP_IS.alone) return true;
  return false;
}

/** The cast whose keys wizard s is shown now: the one the people before them need, if they haven't used it on such people yet. In the hurt from the road's turn nobody says which. */
export function castHint(w: World, s: number): Taught | undefined {
  const inf = w.inf;
  if (!inf || !wellFree(w) || !w.seats.active[s] || !alive(w, s) || !runeMax(w, s, EL.life)) return undefined;
  const has = (t: Taught): boolean => (inf.taught[s] & TAUGHT[t]) !== 0;
  if (!has('ring') && left(w, CROWD) >= 1 && inCrowd(w, CP.round) && toGroup(w, s, CROWD) < CAMP_IS.nearCrowd) return 'ring';
  const bram = toBram(w, s);
  if (bram < CAMP_IS.nearBram) return has('beam') || (inf.heldT[OLD] > 0 && inf.by[OLD] === s) ? undefined : 'beam'; // gone while their beam is on him, back if they let go too soon
  if (!has('spring')) for (let r = 0; r < ROWS.length; r++) if (left(w, r) >= 2 && rowLit(w, r) && !rowTended(w, r) && toGroup(w, s, r) < CAMP_IS.nearRow) return 'spring';
  if (!has('self') && inf.state[IS.road] && w.bodies.hp[s] < CAMP_IS.self * normalHp(w, s) && !hurtNear(w, s)) return 'self';
  return undefined;
}

/** Where each idle wizard is called to: Bram, else a row with nobody at it, a different one for each. Undefined for whoever is busy, while one from the road is sinking, and once the road up is open. */
export function campCall(w: World, seat: number): [number, number] | undefined {
  const inf = w.inf, well = inf && infirmaryWell(w.def);
  if (!well || !wellFree(w) || inf.state[IS.road] || inf.phase.some((_, k) => goingNow(w, k))) return undefined;
  const open: { r: number; at: readonly [number, number]; taken: boolean }[] = [];
  const idle = (s: number): boolean => !!w.seats.active[s] && alive(w, s) && inf.idleT[s] >= T(CAMP_IS.idle);
  for (let r = 0; r < ROWS.length; r++) if (left(w, r) && !rowTended(w, r)) open.push({ r, at: MIDDLE[r], taken: false });
  const old = inf.slot[OLD];
  if (old >= 0 && inf.phase[OLD] === PT.down && !inf.heldT[OLD]) open.unshift({ r: -1, at: [w.bodies.x[old] - well.x, w.bodies.y[old] - well.y], taken: false });
  const far = (s: number, o: { at: readonly [number, number] }): number => len(well.x + o.at[0] - w.bodies.x[s], well.y + o.at[1] - w.bodies.y[s]);
  // whoever is already at one has it
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) for (const o of open) if (!o.taken && far(s, o) < CAMP_IS.at) { o.taken = true; if (s === seat) return undefined; break; }
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!idle(s) || len(w.bodies.x[s] - well.x, w.bodies.y[s] - well.y) > CAMP_IS.follow) continue;
    let best: typeof open[number] | undefined;
    for (const o of open) if (!o.taken && (o.r < 0 || !best || (best.r >= 0 && far(s, o) < far(s, best)))) best = o;
    if (best) best.taken = true;
    if (s === seat) return best && [well.x + best.at[0], well.y + best.at[1]];
  }
  return undefined;
}

/** Is row r still hurt, with nobody healing it? */
export const rowWaits = (w: World, r: number): boolean => left(w, r) > 0 && !rowTended(w, r);
/** Is row r waiting, Bram seen to, and somebody idle called to it? */
export function rowCalls(w: World, r: number): boolean {
  if (!w.inf || !rowWaits(w, r) || !wellFree(w) || w.inf.phase[OLD] !== PT.safe) return false;
  const well = infirmaryWell(w.def)!, x = well.x + MIDDLE[r][0], y = well.y + MIDDLE[r][1];
  for (let s = 0; s < MAX_SEATS; s++) { const at = campCall(w, s); if (at && len(at[0] - x, at[1] - y) < 0.1) return true; }
  return false;
}
