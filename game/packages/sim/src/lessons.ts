/**
 * The classes along the roads of "The evening class" (land-tales.ts `class`): pupils who cast with a rod, each class before the crystal its rods
 * were cut from.
 *
 *   RODS     A pupil marks the ground by a wizard and casts, a second later. A rod holds a few spells. Then its holder runs back to the crystal and stands there
 *            till it is full, and that is the time to catch them. A hit breaks a cast off. They never strike a blow.
 *   WATER    It bursts on your far side from the grabbers, and washes you down to them.
 *   COLD     It slows you, and the shields close in.
 *   CLIFF    Earth, in the road under the cliff. There is no crystal: they keep behind the brutes who carry their books, and get their breath back there.
 *            The archers up on the cliff failed the test, and shoot at anybody who can cast: at them too, and they throw rocks back.
 *            Once the bell has rung chalk comes down on that road, on everybody in it.
 *
 * With a class beaten its crystal goes home, and its rods are dark in the last fight too (class.ts `closed`).
 * why: design/2026-12-30-close-a-class-and-he-loses-it
 */
import { ARCH } from './archetypes';
import { ROW, rowSpec } from './class';
import { WALL, compile } from './compile';
import { T } from './config';
import { clearLine, fireSpell } from './effects';
import { looseArrow } from './enemies';
import { len } from './geom';
import type { Rest } from './mode';
import { hit, hitOpts, spellPayload } from './payload';
import { marker, taleEnded } from './folk';
import type { MarkerDef } from './room';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, alive, type World } from './world';

export const LESSONS = {
  /** Spells in a full rod; s it takes to fill, and to get one's breath back on the cliff road; how near the crystal, u. */
  rod: 3, fills: 1.8, breath: 5, near: 2.3,
  /** s of winding up, and between two spells of one pupil; the damage that breaks a cast off, and s before the next try. */
  winds: 1, every: 2.6, hits: 6, breaks: 1.4,
  /** u from a wizard that they cast from, at which they come nearer, and at which they back off. */
  reach: 12, comes: 9.5, backs: 4.5,
  /** Of each row's spell, as a share of a wizard's. */
  power: [0, 0.45, 0.35, 0.5] as readonly number[],
  /** u to the side of the wizard, away from where they are to be washed to, that Water comes down. */
  washes: 0.9,
  /** How many of a class wind up at once: this and one more for each wizard. */
  atOnce: 1,
  /** The crystal on its stand, half as wide as it is, u. */
  stand: 0.7,
  /** The archers over the road: s between two arrows at the class below, how far they shoot, u, and what one does. */
  archers: { every: 2.4, reach: 17, hurts: 7 },
  /** The chalk: s between two falls, s its shade warns of it, how wide it comes down, u, and how hard, as a share of a rock's. */
  chalk: { every: 3.2, warns: 1.4, r: 1.6, hurts: 1.3 },
} as const;
interface Lesson { readonly id: string; readonly row: number; readonly k: number }
const CLASSES: readonly Lesson[] = [['waterclass', ROW.water], ['coldclass', ROW.cold], ['cliff', ROW.earth]].map(([id, row]) => ({ id: id as string, row: row as number, k: STOPS.findIndex((s) => s.id === id) }));
const CLIFF = CLASSES[2];
/** The crystal before a class; the road under the cliff has none. */
const crystalOf = (w: World, c: Lesson): MarkerDef | undefined => (c === CLIFF ? undefined : marker(w, `${c.id}-crystal`));

const phaseOf = (w: World, k: number): number => w.trip!.stops[k * STOP_SLOTS];
/** SS.up of trip.ts: which crews of a stop have noticed. */
const crewsUp = (w: World, k: number): number => w.trip!.stops[k * STOP_SLOTS + 1];
const canAct = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];
const living = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const lessonOf = (w: World, i: number): Lesson | undefined => (w.trip!.stop[i] ? CLASSES.find((c) => c.k === w.trip!.stop[i] - 1) : undefined);

/** Classes the party has closed, as bits (1 << ROW). The road under the cliff has none to close. */
export const closedNow = (w: World): number => CLASSES.reduce((n, c) => (c !== CLIFF && phaseOf(w, c.k) === STOP_PHASE.won ? n | (1 << c.row) : n), 0);
/** The crystals that stand out in the open yet: of which row, and where. */
export function crystalsNow(w: World): { row: number; x: number; y: number }[] {
  if (!w.klass || !w.trip) return [];
  return CLASSES.flatMap((c) => { const m = crystalOf(w, c); return m && phaseOf(w, c.k) !== STOP_PHASE.won && !taleEnded(w) ? [{ row: c.row, x: m.x, y: m.y }] : []; });
}
export interface Rod { /** The row it is of. */ readonly row: number; /** Spells left in it. */ readonly left: number; /** How far it is filled up again, 0 to 1: 0 for one who isn't at it. */ readonly fills: number }
/** What the rod of a pupil along the roads has in it. */
export function rodNow(w: World, i: number): Rod | undefined {
  const q = w.klass;
  if (!q?.road[i] || !living(w, i)) return undefined;
  return { row: q.road[i], left: q.rod[i], fills: q.rod[i] ? 0 : Math.max(0, 1 - q.wait[i] / T(LESSONS.fills)) };
}
/** Where chalk is about to come down on the road, and s until it does. */
export function roadChalk(w: World): { x: number; y: number; t: number }[] {
  const q = w.klass;
  return q ? [0, 1, 2].filter((k) => q.cliff[1 + k] > 0).map((k) => ({ x: q.falls[2 * k], y: q.falls[2 * k + 1], t: q.cliff[1 + k] / 60 })) : [];
}

function nearestWizard(w: World, x: number, y: number): [number, number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && alive(w, s) && !b.downed[s]) { const d = len(b.x[s] - x, b.y[s] - y); if (d < bd) { bd = d; best = s; } }
  return [best, bd];
}
/** The nearest body of stop k of one of these kinds to body i, or -1. */
function nearestOf(w: World, i: number, k: number, kinds: readonly number[], reach = Infinity): number {
  const b = w.bodies;
  let best = -1, bd = reach;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && living(w, j) && w.trip!.stop[j] === k + 1 && kinds.includes(b.arch[j])) { const d = len(b.x[j] - b.x[i], b.y[j] - b.y[i]); if (d < bd) { bd = d; best = j; } }
  return best;
}

/** Where a pupil who has noticed the party goes, or undefined for anybody else. `lurks`: who hasn't (trip.ts). */
export function lessonRest(w: World, i: number, lurks: (w: World, i: number) => boolean): Rest | undefined {
  const q = w.klass!, b = w.bodies, c = q.road[i] ? lessonOf(w, i) : undefined;
  if (!c || lurks(w, i) || taleEnded(w)) return undefined;
  const x = b.x[i], y = b.y[i], [t, d] = nearestWizard(w, x, y), own = w.trip!.place[i];
  if (q.cast[i] || t < 0) return [x, y];
  if (c === CLIFF) {
    // behind whoever carries the books
    const by = nearestOf(w, i, c.k, [ARCH.brute, ARCH.carrier], 14);
    if (by >= 0) { const e = Math.max(1e-6, len(b.x[by] - b.x[t], b.y[by] - b.y[t])), ux = (b.x[by] - b.x[t]) / e, uy = (b.y[by] - b.y[t]) / e, side = own % 2 ? 0.8 : -0.8; return [b.x[by] + ux * 2.1 - uy * side, b.y[by] + uy * 2.1 + ux * side]; }
  } else if (!q.rod[i]) {
    const m = crystalOf(w, c);
    // (each at a side of their own, on the side the class is on)
    if (m) { const a = 0.25 + ((own % 5) - 2) * 0.09; return [m.x + cosTurns(a) * 1.7, m.y + sinTurns(a) * 1.7, 1.15]; }
  }
  const ux = (x - b.x[t]) / (d || 1), uy = (y - b.y[t]) / (d || 1);
  if (d > LESSONS.comes) return [b.x[t] + ux * (LESSONS.comes - 1), b.y[t] + uy * (LESSONS.comes - 1)];
  return d < LESSONS.backs ? [x + ux * 2.5, y + uy * 2.5, 0.8] : [x, y];
}

/** Marks the ground for pupil i's spell: by a wizard, or (rocks) at an archer who shoots at them. */
function aims(w: World, i: number, c: Lesson): boolean {
  const q = w.klass!, b = w.bodies, [t, d] = nearestWizard(w, b.x[i], b.y[i]);
  if (c === CLIFF && (q.rod[i] + w.trip!.place[i]) % 2 === 0) {
    const up = nearestOf(w, i, c.k, [ARCH.caster], LESSONS.reach + 4);
    if (up >= 0) { q.tx[i] = b.x[up]; q.ty[i] = b.y[up]; return true; }
  }
  if (t < 0 || d > LESSONS.reach || (c === CLIFF && !clearLine(w, b.x[i], b.y[i], b.x[t], b.y[t], b.team[i]))) return false;
  const ux = (b.x[t] - b.x[i]) / (d || 1), uy = (b.y[t] - b.y[i]) / (d || 1), off = c === CLIFF ? 0 : ((w.trip!.place[i] % 3) - 1) * 0.7;
  q.tx[i] = b.x[t] - uy * off; q.ty[i] = b.y[t] + ux * off;
  // (the grabbers wait in the pond's bed, away from the crystal)
  const m = c.row === ROW.water ? crystalOf(w, c) : undefined;
  if (m) { const e = Math.max(1e-6, len(m.x - b.x[t], m.y - b.y[t])); q.tx[i] += ((m.x - b.x[t]) / e) * LESSONS.washes; q.ty[i] += ((m.y - b.y[t]) / e) * LESSONS.washes; }
  return true;
}
function tickPupil(w: World, i: number, c: Lesson, room: number): void {
  const q = w.klass!, b = w.bodies, L = LESSONS;
  if (q.cast[i]) {
    if (!canAct(w, i) || b.hp[i] < q.was[i] - L.hits) { q.cast[i] = 0; q.wait[i] = T(L.breaks); return; }
    const face = atan2Turns(q.ty[i] - b.y[i], q.tx[i] - b.x[i]);
    b.face[i] = face;
    if (++q.cast[i] <= T(L.winds)) return;
    q.cast[i] = 0; q.rod[i]--; q.wait[i] = q.rod[i] ? T(L.every) : T(c === CLIFF ? L.breath : L.fills);
    fireSpell(w, i, rowSpec(c.row), face, q.tx[i], q.ty[i], 0, { scale: L.power[c.row], lasts: 0.25 });
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], x2: q.tx[i], y2: q.ty[i], ev: EV.pupilCasts, look: rowSpec(c.row).look });
    return;
  }
  if (!q.rod[i]) {
    const m = crystalOf(w, c);
    // (only at the crystal does it fill; whoever is hit there has to begin again)
    if (m && (len(b.x[i] - m.x, b.y[i] - m.y) > L.near || !canAct(w, i) || b.hp[i] < q.was[i])) { q.wait[i] = T(L.fills); q.was[i] = b.hp[i]; return; }
    if (m) b.face[i] = atan2Turns(m.y - b.y[i], m.x - b.x[i]);
    if (--q.wait[i] <= 0) { q.rod[i] = L.rod; q.wait[i] = T(0.4); }
    return;
  }
  if (q.wait[i] > 0) { q.wait[i]--; return; }
  if (room <= 0 || !canAct(w, i) || !aims(w, i, c)) return;
  q.cast[i] = 1; q.was[i] = b.hp[i];
}

/** The crystal of a class stands in the way of feet and of shots. */
function tickStands(w: World, near: number): void {
  const wl = w.walls, h = LESSONS.stand;
  for (const c of CLASSES) {
    const m = crystalOf(w, c);
    if (!m) continue;
    const mine: number[] = []; for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && len((wl.x1[k] + wl.x2[k]) / 2 - m.x, (wl.y1[k] + wl.y2[k]) / 2 - m.y) < h + 0.1) mine.push(k);
    const want = phaseOf(w, c.k) !== STOP_PHASE.won && !taleEnded(w) && nearestWizard(w, m.x, m.y)[1] < near;
    if (want === mine.length > 0) continue;
    if (!want) { for (const k of mine) wl.type[k] = WALL.none; continue; }
    for (const [x1, y1, x2, y2] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) {
      const k = wl.type.findIndex((t, n) => !t && !(wl.charge[n] > 0));
      if (k < 0) return;
      wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.x1[k] = m.x + x1; wl.y1[k] = m.y + y1; wl.x2[k] = m.x + x2; wl.y2[k] = m.y + y2; wl.hp[k] = wl.maxHp[k] = 999; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1);
    }
  }
}

const rock = spellPayload(compile(['earth'], 'force'));
/** Is body i one of the archers up on the cliff (not one who came running to help the class)? They stay there, out of the way of blades, until somebody climbs up to them. */
export const upOnCliff = (w: World, i: number): boolean => !!w.klass && w.bodies.arch[i] === ARCH.caster && w.trip!.stop[i] === CLIFF.k + 1 && w.trip!.place[i] < STOPS[CLIFF.k].who.length;
/** The road under the cliff: the archers against the class, and what the hill does after the bell. */
function tickCliff(w: World, lurks: (w: World, i: number) => boolean): void {
  const q = w.klass!, b = w.bodies, A = LESSONS.archers, C = LESSONS.chalk, on = phaseOf(w, CLIFF.k) === STOP_PHASE.fight, inIt: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!living(w, i) || w.trip!.stop[i] !== CLIFF.k + 1) continue;
    if (!upOnCliff(w, i)) { inIt.push(i); continue; }
    b.team[i] = TEAM.strays;
    if (!on || lurks(w, i) || !canAct(w, i) || (w.clock[0] + i * 31) % T(A.every)) continue;
    const t = nearestOf(w, i, CLIFF.k, [ARCH.pupil, ARCH.brute, ARCH.carrier], A.reach);
    if (t >= 0) { const d = len(b.x[t] - b.x[i], b.y[t] - b.y[i]) || 1; looseArrow(w, i, (b.x[t] - b.x[i]) / d, (b.y[t] - b.y[i]) / d, A.hurts); }
  }
  if (!on) { q.cliff.fill(0); return; }
  for (let k = 0; k < 3; k++) {
    if (!q.cliff[1 + k] || --q.cliff[1 + k]) continue;
    const x = q.falls[2 * k], y = q.falls[2 * k + 1];
    for (let i = 0; i < MAX_BODIES; i++) if ((i < MAX_SEATS ? b.kind[i] === KIND.wizard && alive(w, i) && !b.downed[i] : inIt.includes(i)) && len(b.x[i] - x, b.y[i] - y) < C.r) { const d = Math.max(1e-6, len(b.x[i] - x, b.y[i] - y)); hit(w, i, rock, hitOpts(rock, -1, C.hurts, (b.x[i] - x) / d, (b.y[i] - y) / d)); }
    w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, amount: C.r, ev: EV.chalkLands });
  }
  // the bell: with it come those who were late, and the chalk
  if (!(crewsUp(w, CLIFF.k) & 2)) return;
  const n = q.cliff[0]++;
  if (n === 0) { const m = marker(w, 'cliff-2')!; w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: m.x, y: m.y, ev: EV.classBell }); }
  if (n < T(1.2) || (n - T(1.2)) % T(C.every)) return;
  const time = Math.floor((n - T(1.2)) / T(C.every)), seats: number[] = [], m = marker(w, 'cliff')!;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && alive(w, s) && !b.downed[s] && len(b.x[s] - m.x, b.y[s] - m.y) < 24) seats.push(s);
  // (one by a wizard, one by one of theirs, and one between)
  const s = seats[time % Math.max(1, seats.length)], e = inIt[time % Math.max(1, inIt.length)] ?? s;
  if (s === undefined) return;
  const at = [[b.x[s], b.y[s], 0.7], [b.x[e], b.y[e], 0.4], [(b.x[s] + b.x[e]) / 2, (b.y[s] + b.y[e]) / 2, 2.4]];
  at.forEach(([x, y, r], k) => { const a = (time * 0.382 + k * 0.33) % 1; q.falls[2 * k] = x + cosTurns(a) * r; q.falls[2 * k + 1] = y + sinTurns(a) * r; q.cliff[1 + k] = T(C.warns) + k * 9; });
}

/** Whoever has just been laid along the road belongs to their class from the start, with a full rod (class.ts sweeps away whoever is Vidar's). */
export function tagPupils(w: World): void {
  const q = w.klass!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (!q.road[i] && !q.row[i] && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.pupil) {
    const c = CLASSES.find((l) => w.trip!.stop[i] === l.k + 1);
    if (c) { q.road[i] = c.row; q.rod[i] = LESSONS.rod; q.wait[i] = T(0.5 + (w.trip!.place[i] % 4) * 0.7); }
  }
}
/** Once a tick, on a land with these classes. */
export function tickLessons(w: World, lurks: (w: World, i: number) => boolean, near: number): void {
  const q = w.klass!, b = w.bodies;
  tickStands(w, near);
  for (const c of CLASSES) {
    const them: number[] = [];
    let casting = 0, wizards = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (living(w, i) && b.arch[i] === ARCH.pupil && w.trip!.stop[i] === c.k + 1) {
      them.push(i); if (q.cast[i]) casting++;
    }
    if (!them.length) continue;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && !b.downed[s]) wizards++;
    for (const i of them) {
      if (lurks(w, i) || taleEnded(w)) { q.cast[i] = 0; continue; }
      const was = q.cast[i];
      tickPupil(w, i, c, LESSONS.atOnce + wizards - casting);
      if (!was && q.cast[i]) casting++;
    }
  }
  if (CLIFF.k >= 0 && marker(w, 'cliff')) tickCliff(w, lurks);
}
