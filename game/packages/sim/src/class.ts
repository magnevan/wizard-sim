/**
 * The last fight of "The evening class": Vidar, a wizard left alone at his post, saws up the Earth crystal in the mine and teaches goblins to
 * cast with the splinters. He fights by the party's own rules: his Shield keeps everything out, and he can't cast through it.
 *
 *   LESSON  Three rows on three benches cast in turn: Water soaks, Cold freezes who is wet, Earth breaks who is frozen. Meanwhile he holds his
 *           Shield and saws. When half a row is broken off or gone as its turn comes, or its rods are dark since its class was closed, it falls out of step: the
 *           class watches while he drops the Shield to do that step himself, and he can be hurt until he has it up again.
 *   PLACE   The floor he has prepared: turrets, glyphs, stone walls. He saws with half his mind on the Shield, so every hit drains it, Arcane
 *           most of all. When it breaks his turrets fall silent and he can be hurt until it is back. While somebody rings the bell, late pupils come down
 *           the ramps.
 *   ALL     Everything he knows: he wards himself against the element that has hurt him most, throws rocks, brings chalk down, and then
 *           lets go of all his Arcane at once: be behind something. After that his runes are spent, and he takes it all.
 *
 * A round ends with a third of his health gone, and he can lose no more in it; between two of them everything stands still (moment.ts). With
 * everybody down or gone the round starts over. The place is a ClassSite, so the fight stands wherever a story puts a mine.
 * why: design/2026-12-30-he-fights-by-your-rules
 */
import type { Deeds } from './deeds';
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL, compile, type SpellSpec } from './compile';
import { BODY, T } from './config';
import { channelTick, clearLine, fireSpell } from './effects';
import { EL, N_EL } from './elements';
import type { FolkLine } from './folk';
import { angleDiff, len } from './geom';
import { hit, hitOpts, spellPayload } from './payload';
import { payloadDamage } from './walls';
import { MOMENTS, moment, momentNow } from './moment';
import { canStand } from './nav';
import { getUp } from './rally';
import type { Rest } from './mode';
import { allDown, forgetFall, here, risesAlone } from './sink';
import { markerOf } from './room';
import { spawnEnemy } from './spawn';
import { castStructure } from './structures';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, DEVICE, EV, KIND, MAX_BODIES, MAX_DEVICES, MAX_SEATS, MAX_WALLS, TERRAIN, type World } from './world';

type Four = readonly [number, number, number, number];
export const CLASS = {
  /** × his health (ARCHETYPES), pupils in a row, turrets, and how many late pupils may be about, for one to four wizards. */
  party: [1, 1.5, 1.9, 2.3] as Four, row: [2, 2, 3, 4] as Four, turrets: [1, 2, 2, 3] as Four, late: [2, 3, 4, 5] as Four,
  /** u from the crystal at which the fight begins, and at which nobody is there any more; s of that, and s of everybody down, till the round starts over; s after it is won until the room does. */
  begins: 14, leaves: 34, /** u from him that he and his class aim, on a land. */ reach: 45, away: 6, down: 2.5, won: 14,
  /** u between two of a row. */
  apart: 4,
  /** His Shield: its middle from the crystal's, how wide, of how many panes, and s it takes to stand again, in which it pushes whoever is inside out of it. */
  dome: { x: -0.7, r: 3.5, panes: 14, rises: 0.7 },
  /** The crystal he saws: half as wide as it is, u. */
  crystal: 0.85,
  /**
   * The lesson, s: the first word, a row's turn, how long a row winds up, the rest after the third row. `spread`: u between two pupils' marks. `hits`: the damage that breaks
   * off one pupil's cast. `power`: of a row's spells, as a share of a wizard's. `both`: from so many wizards on, two rows cast at once.
   */
  lesson: { first: 2.2, turn: 2.5, winds: 1, rests: 2.6, spread: 2.3, hits: 6, power: { water: 0.35, cold: 0.3, earth: 0.4 }, both: 4 },
  /** Doing a step himself: s of wind-up, s of spraying Cold and how fast it turns (turns/s), s he stands open in all, s between two spells meanwhile (while classes are closed), and his spells' power. */
  himself: { winds: 0.9, sprays: 2.4, turns: 0.09, open: 7.5, every: 2.2, power: 0.7, rock: 0.7 },
  /** The place he prepared: what his Shield stands (× `party`), how much Arcane's disruption counts, s without a hit until it mends and how much a s, s he is open once it breaks. */
  place: { pool: 70, arcane: 1.6, mends: 3, mend: 6, open: 7, rocks: 2.2, rings: 8, first: 3, turret: 11 },
  /** Everything he knows, s: he wards himself, throws rocks, brings chalk down, glows, and is spent. `lets`: the share he takes of what his ward is against; `guarded`: of all else, until he is spent. */
  all: { wards: 1.2, rocks: 3, every: 1.3, chalk: 1.4, glow: 2.2, spent: 5.5, lets: 0.1, guarded: 0.45, falls: 3, chalkR: 1.7, chalkHurts: 1.6, block: 0.8, blast: 15, burst: 3.2, rock: 0.8, pace: 3.2, ring: 5.6 },
  /** The share of his health a round takes. */
  share: 1 / 3,
} as const;
export const CLASS_PHASE = { waits: 0, lesson: 1, place: 2, all: 3, won: 4 } as const;
/** What he does in the last round. */
export const KNOWS = { wards: 0, rocks: 1, chalk: 2, glow: 3, spent: 4 } as const;
export const ROW = { none: 0, water: 1, cold: 2, earth: 3, bell: 4, late: 5 } as const;
/** The element of each row. */
export const ROW_EL: readonly number[] = [0, EL.water, EL.cold, EL.earth];
interface Pt { readonly x: number; readonly y: number }
export interface ClassSite {
  readonly crystal: Pt; /** Where he saws. */ readonly saws: Pt;
  /** The middle of each bench. */ readonly rows: readonly Pt[];
  /** Where late pupils come in. */ readonly late: readonly Pt[]; readonly bell: Pt;
}

const S = {
  phase: 0, t: 1, vidar: 2, party: 3, /** Closed classes, as bits (1 << row). */ closed: 4, /** Ticks into the lesson. */ beat: 5, /** The row whose turn it is, and the second one. */ turn: 6, turn2: 7,
  /** Ticks his Shield is down for yet; ticks until it stands. */ open: 8, rises: 9, /** The step he does himself (a row), and ticks into it. */ self: 10, selfT: 11,
  hit: 12, bell: 13, ring: 14, does: 15, doesT: 16, ward: 17, away: 18, down: 19, line: 20, lineAt: 21, lineBy: 22, slices: 23, broke: 24, left: 25, spot: 26, cycles: 27, chalk: 28, said: 31, /** Nobody is near its land (class-land.ts): the place is empty. */ asleep: 52, size: 53,
} as const;
const A = { hp: 0, max: 1, pool: 2, poolMax: 3, face: 4, ax: 5, ay: 6, x: 7, y: 8, chalk: 9, used: 16, size: 32 } as const;
/**
 * `state` and `at`: the slots above. Per body: `row` (ROW) and its place in it, where its spell will land, and its health as it began to cast.
 * Of a pupil along the roads (lessons.ts): `road`, the row whose element their rod has, the spells left in it, and ticks till the next or till it is full.
 * `cliff` and `falls`: the chalk that comes down on the road there.
 */
export interface Klass { state: Int32Array; at: Float64Array; row: Uint8Array; place: Uint8Array; cast: Int32Array; tx: Float64Array; ty: Float64Array; was: Float64Array; road: Uint8Array; rod: Uint8Array; wait: Int32Array; cliff: Int32Array; falls: Float64Array }
export const newKlass = (): Klass => ({
  state: new Int32Array(S.size), at: new Float64Array(A.size), row: new Uint8Array(MAX_BODIES), place: new Uint8Array(MAX_BODIES), cast: new Int32Array(MAX_BODIES),
  tx: new Float64Array(MAX_BODIES), ty: new Float64Array(MAX_BODIES), was: new Float64Array(MAX_BODIES),
  road: new Uint8Array(MAX_BODIES), rod: new Uint8Array(MAX_BODIES), wait: new Int32Array(MAX_BODIES), cliff: new Int32Array(4), falls: new Float64Array(6),
});

const VIDAR = 'Vidar', GAUTE = 'Gaute';
export const CLASS_SAYS: readonly (readonly [who: string, text: string])[] = [
  ['', ''], [GAUTE, 'The village is sliding!'], [VIDAR, 'Then they should move.'], [VIDAR, 'Water!'], [VIDAR, 'Cold!'], [VIDAR, 'Earth!'], [VIDAR, "Nobody? Then I'll do it myself."],
  [VIDAR, "Now you see how it's done with everything prepared."], [VIDAR, 'You broke it. Nobody has broken it before.'], [VIDAR, "Sit down! We're not finished!"], [VIDAR, 'Then you get everything I know.'],
  [VIDAR, "That one won't work twice."], [GAUTE, 'Get behind something!'], [VIDAR, 'Wait. I have to…'], [VIDAR, 'They stood up when I came in.'], [GAUTE, 'Eleven letters. Somebody should have come.'],
  [GAUTE, "That crystal holds the hill up! I told him, and he walled me in!"],
];
const SAYS = { slides: 1, move: 2, row: 2, himself: 6, prepared: 7, broke: 8, sit: 9, know: 10, ward: 11, hide: 12, spent: 13, end: 14, gaute: 15, walled: 16 } as const;
const STANDS = 3.2;

const of = (list: Four, w: World): number => list[Math.max(0, Math.min(3, w.klass!.state[S.party] - 1))];
/** Is seat s where he is? In the test room everybody is; on a land a friend can be fighting somewhere else. */
const isHere = (w: World, s: number): boolean => !w.trip || len(w.bodies.x[s] - w.klass!.at[A.x], w.bodies.y[s] - w.klass!.at[A.y]) < CLASS.reach;
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s] && w.bodies.hp[s] > 0;
const living = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const canAct = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];
function say(w: World, line: number, again = false): void { const st = w.klass!.state; if (st[S.said + line] && !again) return; st[S.said + line] = 1; st[S.line] = line; st[S.lineAt] = w.clock[0]; }

/** Is body i Vidar? */
export const isVidar = (w: World, i: number): boolean => !!w.klass && i >= MAX_SEATS && w.klass.state[S.vidar] === i + 1;
/** Has he been beaten? He is no enemy any more, though he kneels there yet. */
export const vidarDone = (w: World, i: number): boolean => isVidar(w, i) && w.klass!.state[S.phase] === CLASS_PHASE.won;
/** Does his Shield stand, or is it on its way up? */
export const shieldUp = (w: World): boolean => { const st = w.klass!.state; return (st[S.phase] === CLASS_PHASE.waits || st[S.phase] === CLASS_PHASE.lesson || st[S.phase] === CLASS_PHASE.place) && !st[S.open]; };
/** The row body i belongs to (ROW), 0 for nobody of the class. */
export const rowOf = (w: World, i: number): number => (w.klass && living(w, i) && w.bodies.arch[i] === ARCH.pupil ? w.klass.row[i] : 0);

export interface ClassNow {
  phase: number; t: number; vidar: number; hp: number; /** Of three rounds, how much of this one's third he has lost (0 to 1). */ lost: number;
  shield: boolean; /** How whole his Shield is, 0 to 1. */ pool: number; /** The row whose turn it is, and how far wound up (0 to 1; past it, 0). */ turn: number; winds: number;
  /** The step he does himself (a row), and s into it. */ self: number; selfT: number; does: number; doesT: number; /** The element he is warded against. */ ward: number;
  closed: number; bell: number; /** s since it was last rung. */ rang: number; /** Slices sawn off the crystal: 0 to 3. */ slices: number; /** Where chalk is about to fall, and s until it lands. */ chalk: readonly { x: number; y: number; t: number }[];
}
export function classNow(w: World): ClassNow | null {
  const q = w.klass;
  if (!q) return null;
  const st = q.state, at = q.at, phase = st[S.phase], top = 1 - CLASS.share * Math.max(0, phase - 1), hp = at[A.max] ? at[A.hp] / at[A.max] : 1, into = turnInto(w);
  return {
    phase, t: st[S.t], vidar: st[S.vidar] - 1, hp, lost: phase >= 1 && phase <= 3 ? Math.max(0, Math.min(1, (top - hp) / CLASS.share)) : 0, shield: shieldUp(w), pool: at[A.poolMax] ? at[A.pool] / at[A.poolMax] : 1,
    turn: phase === CLASS_PHASE.lesson ? st[S.turn] : 0, winds: st[S.turn] && into < T(CLASS.lesson.winds) ? into / T(CLASS.lesson.winds) : 0, self: st[S.self], selfT: st[S.selfT] / 60, does: st[S.does], doesT: st[S.doesT] / 60, ward: st[S.ward],
    closed: st[S.closed], bell: st[S.bell] - 1, rang: phase === CLASS_PHASE.place ? CLASS.place.rings - st[S.ring] / 60 : 99, slices: Math.min(3, st[S.slices]),
    chalk: [0, 1, 2].filter((k) => st[S.chalk + k] > 0).map((k) => ({ x: at[A.chalk + 2 * k], y: at[A.chalk + 2 * k + 1], t: st[S.chalk + k] / 60 })),
  };
}
/** Is pupil i winding up a spell: how far (0 to 1), and where it will land. */
export function castNow(w: World, i: number): { row: number; winds: number; x: number; y: number } | undefined {
  const q = w.klass;
  return q?.cast[i] && living(w, i) ? { row: q.road[i] || q.row[i], winds: Math.min(1, q.cast[i] / T(CLASS.lesson.winds)), x: q.tx[i], y: q.ty[i] } : undefined;
}
export function classLine(w: World): FolkLine | undefined {
  const st = w.klass?.state;
  if (!st) return undefined;
  const on = moment(w), k = on?.name === 'slides' ? (on.t < 2.7 ? SAYS.slides : SAYS.move) : on?.name === 'runs' ? SAYS.sit : st[S.line], i = st[S.vidar] - 1;
  if (!k || i < 0 || (!on && w.clock[0] - st[S.lineAt] >= T(STANDS))) return undefined;
  const [who, text] = CLASS_SAYS[k], wall = markerOf(w.def, 'gaute-0') ?? { x: w.klass!.at[A.x], y: w.klass!.at[A.y] };   // (Gaute calls from behind the wall that was built across his way out)
  return { key: `class-${k}-${on ? 'm' : st[S.lineAt]}`, who, text, body: who === VIDAR ? i : -1, at: who === VIDAR ? [w.bodies.x[i], w.bodies.y[i]] : [wall.x, wall.y] };
}
/** Body i's slot has somebody new in it. */
export function classForgets(w: World, i: number): void {
  const q = w.klass;
  if (!q) return;
  if (q.state[S.vidar] === i + 1) q.state[S.vidar] = 0;
  if (q.state[S.bell] === i + 1) q.state[S.bell] = 0;
  q.row[i] = q.place[i] = q.cast[i] = q.road[i] = q.rod[i] = q.wait[i] = 0;
}

// ---- what reaches him ----

/** Nothing hurts him behind his Shield in the lesson, or when a round is over; nor the pupils in the row before anything has begun. */
export const vidarShut = (w: World, i: number): boolean => {
  if (!isVidar(w, i)) return false;
  const p = w.klass!.state[S.phase];
  return p === CLASS_PHASE.waits || p === CLASS_PHASE.won || (p === CLASS_PHASE.lesson && shieldUp(w));
};
/** Something meets his Shield: `dmg`, and Arcane's `disrupt`. In the lesson he has all his mind on it, and it stands. */
export function shieldHit(w: World, k: number, dmg: number, disrupt: number): boolean {
  const st = w.klass!.state;
  if (w.walls.type[k] !== WALL.barrier || w.walls.owner[k] !== st[S.vidar] - 1) return false;
  if (st[S.phase] === CLASS_PHASE.place) drains(w, dmg + CLASS.place.arcane * disrupt);
  return true;
}
function drains(w: World, d: number): void { const q = w.klass!; if (d <= 0) return; q.at[A.pool] = Math.max(0, q.at[A.pool] - d); q.state[S.hit] = w.clock[0]; }
/** The share of a spell or blow that Vidar takes; `els` at `at`, `scale`: what the spell carries. What gets past his Shield's rim to him drains it too. */
export function vidarTakes(w: World, i: number, src: number, els?: Uint8Array, at = 0, scale = 1, spell = true): number {
  if (!isVidar(w, i) || src >= MAX_SEATS) return 1;
  const q = w.klass!, st = q.state;
  if (st[S.phase] === CLASS_PHASE.place && shieldUp(w)) { if (els) drains(w, payloadDamage(els, at, scale, spell)); return 0; }
  let all = 0, met = 0;
  if (els) for (let id = 1; id <= N_EL; id++) { const n = els[at * N_EL + id - 1]; if (!n || id === EL.sigil || id === EL.shield) continue; all += n; if (kin(id) === st[S.ward]) met += n; q.at[A.used + kin(id)] += n * scale; }
  if (st[S.phase] !== CLASS_PHASE.all || st[S.does] === KNOWS.spent) return 1;
  const warded = st[S.ward] && all ? met / all : 0, { lets, guarded } = CLASS.all;
  return guarded + (lets - guarded) * warded;
}
/** Ice is Cold to a ward. */
const kin = (id: number): number => (id === EL.ice ? EL.cold : id);

// ---- the Shield and the crystal ----

const mid = (site: ClassSite): Pt => ({ x: site.crystal.x + CLASS.dome.x, y: site.crystal.y });
function setPane(w: World, owner: number, type: number, x1: number, y1: number, x2: number, y2: number, hp: number, el: number): number {
  const wl = w.walls, k = wl.type.findIndex((t, n) => !t && !(wl.charge[n] > 0));
  if (k < 0) return -1;
  wl.type[k] = type; wl.owner[k] = owner; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.hp[k] = wl.maxHp[k] = hp; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1);
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL); wl.els[k * N_EL + el - 1] = 1;
  return k;
}
function dropDome(w: World, burst: boolean): void {
  const wl = w.walls, i = w.klass!.state[S.vidar] - 1;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.barrier && wl.owner[k] === i && i >= MAX_SEATS) {
    wl.type[k] = WALL.none;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: EL.shield, ev: burst ? EV.wallBreak : EV.dismiss });
  }
}
function raiseDome(w: World, site: ClassSite): void {
  const { r, panes } = CLASS.dome, m = mid(site), i = w.klass!.state[S.vidar] - 1;
  for (let k = 0; k < panes; k++) setPane(w, i, WALL.barrier, m.x + cosTurns(k / panes) * r, m.y + sinTurns(k / panes) * r, m.x + cosTurns((k + 1) / panes) * r, m.y + sinTurns((k + 1) / panes) * r, 999, EL.shield);
}
/** The crystal stands in the way of feet and of shots, as rock does. */
function setCrystal(w: World, site: ClassSite): void {
  const c = CLASS.crystal, { x, y } = site.crystal;
  for (const [x1, y1, x2, y2] of [[-c, -c, c, -c], [c, -c, c, c], [c, c, -c, c], [-c, c, -c, -c]]) setPane(w, TERRAIN, WALL.rock, x + x1, y + y1, x + x2, y + y2, 999, EL.earth);
}
/** Whoever is within `r` of him as the Shield comes up is carried out of it. */
function pushesOut(w: World, site: ClassSite): void {
  const b = w.bodies, m = mid(site);
  for (let i = 0; i < MAX_BODIES; i++) {
    if (!b.kind[i] || (b.hp[i] <= 0 && !b.downed[i]) || isVidar(w, i)) continue;
    const dx = b.x[i] - m.x, dy = b.y[i] - m.y, d = len(dx, dy), need = CLASS.dome.r + b.r[i] + 0.3;
    if (d >= need) continue;
    const u = Math.min(need - d, 9 / 60), nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : 1;
    b.x[i] += nx * u; b.y[i] += ny * u;
  }
}
/** He lets go of the Shield, for `s` seconds. */
function opens(w: World, s: number, broken = false): void {
  const st = w.klass!.state;
  if (!st[S.open]) { dropDome(w, broken); w.events.push({ tick: w.clock[0], kind: 'note', who: st[S.vidar] - 1, x: w.klass!.at[A.x], y: w.klass!.at[A.y], ev: EV.vidarOpens, amount: broken ? 1 : 0 }); }
  st[S.open] = Math.max(st[S.open], T(s)); st[S.rises] = 0;
}
function tickDome(w: World, site: ClassSite): void {
  const q = w.klass!, st = q.state;
  if (st[S.open]) {
    st[S.open]--;
    if (st[S.open] < T(CLASS.dome.rises)) pushesOut(w, site);
    if (!st[S.open]) { st[S.self] = 0; raiseDome(w, site); q.at[A.pool] = q.at[A.poolMax]; w.events.push({ tick: w.clock[0], kind: 'note', who: st[S.vidar] - 1, x: q.at[A.x], y: q.at[A.y], ev: EV.vidarShuts }); }
    return;
  }
  pushesOut(w, site);
}

// ---- setting it up ----

/** u from the crystal that everything of this fight lies within. */
const GROUND = 45;
function clearHis(w: World, site: ClassSite): void {
  const st = w.klass!.state, wl = w.walls, dv = w.devices, b = w.bodies, i = st[S.vidar] - 1;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && ((i >= MAX_SEATS && wl.owner[k] === i) || (wl.owner[k] === TERRAIN && len(wl.x1[k] - site.crystal.x, wl.y1[k] - site.crystal.y) < GROUND))) { wl.type[k] = WALL.none; wl.charge[k] = 0; }
  for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] && i >= MAX_SEATS && dv.owner[k] === i) dv.type[k] = DEVICE.none;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (b.kind[j] === KIND.enemy && ((b.arch[j] === ARCH.pupil && !w.klass!.road[j]) || b.arch[j] === ARCH.vidar)) b.kind[j] = KIND.none;
}
/** Nobody of the class here casts any more. (Those along the roads are lessons.ts's.) */
function stopCasts(w: World): void { const q = w.klass!; for (let i = 0; i < MAX_BODIES; i++) if (!q.road[i]) q.cast[i] = 0; }
/** Everybody has gone from the place: it is empty until somebody comes (setClass, with the round they left it in). */
export function classSleeps(w: World, site: ClassSite): void {
  const st = w.klass!.state, p = st[S.phase], left = p === CLASS_PHASE.waits ? st[S.left] : p;
  if (st[S.asleep]) return;
  clearHis(w, site); stopCasts(w); st.fill(0); w.klass!.row.fill(0);
  st[S.left] = Math.max(CLASS_PHASE.lesson, left); st[S.slices] = Math.min(3, left - 1); st[S.asleep] = 1;
  if (p === CLASS_PHASE.won) st[S.phase] = p;
}
/** For a save: the round he waits with, or that he is beaten. (Nobody is there yet: classSleeps.) */
export const CLASS_DEEDS: Deeds = {
  id: 'vidar',
  keep: (w) => { const st = w.klass!.state, p = st[S.phase]; return { won: +(p === CLASS_PHASE.won), round: p === CLASS_PHASE.won ? 0 : p || st[S.left] }; },
  bring: (w, had) => {
    const st = w.klass!.state, won = had('won') > 0;
    st[S.left] = won ? CLASS_PHASE.won : Math.max(CLASS_PHASE.lesson, Math.min(CLASS_PHASE.all, had('round'))); st[S.slices] = Math.min(3, st[S.left] - 1);
    if (won) st[S.phase] = CLASS_PHASE.won;
  },
};
/** Is nobody there now? */
export const classAsleep = (w: World): boolean => w.klass!.state[S.asleep] === 1;
/** Somebody comes near: he and his class are at it again, short of the classes `closed` (bits, 1 << ROW). Once it is over nobody is. */
export function classWakes(w: World, site: ClassSite, closed: number): void { const st = w.klass!.state; if (!st[S.asleep]) st[S.closed] = closed; else if (st[S.phase] !== CLASS_PHASE.won) setClass(w, site, st[S.left], closed); }
/** Everybody was down: the round begins again. */
export function classAgain(w: World, site: ClassSite): void { const st = w.klass!.state, p = st[S.phase]; if (!st[S.asleep] && p !== CLASS_PHASE.waits && p !== CLASS_PHASE.won) setClass(w, site, p); }
function recount(w: World): void {
  let n = 0, seats = 0;
  for (let s = 0; s < MAX_SEATS; s++) { if (here(w, s) && isHere(w, s)) n++; if (w.seats.active[s]) seats++; }
  w.klass!.state[S.party] = Math.max(1, n || (w.trip ? 1 : seats));
}
/** Phase `p` lies ahead (CLASS_PHASE.lesson: from the beginning), nobody has come yet. `closed`: the classes that have been closed, as bits (1 << ROW). */
export function setClass(w: World, site: ClassSite, p: number, closed = w.klass!.state[S.closed]): void {
  const q = w.klass!, { state: st, at } = q;
  clearHis(w, site);
  st.fill(0); at.fill(0, 0, A.used); q.row.fill(0); stopCasts(w);
  st[S.closed] = closed; st[S.left] = Math.max(CLASS_PHASE.lesson, Math.min(CLASS_PHASE.all, p));
  at[A.x] = site.crystal.x; at[A.y] = site.crystal.y;
  recount(w);
  st[S.slices] = st[S.left] - 1;
  at[A.max] = ARCHETYPES[ARCH.vidar].hp * of(CLASS.party, w); at[A.hp] = at[A.max] * (1 - CLASS.share * (st[S.left] - 1));
  st[S.vidar] = spawnEnemy(w, ARCH.vidar, site.saws.x, site.saws.y, { hp: at[A.max], face: 0 }) + 1;
  if (!st[S.vidar]) return; // (no room for one more body now: tickClass tries again)
  setCrystal(w, site); raiseDome(w, site);
  if (st[S.left] !== CLASS_PHASE.all) seatRows(w, site);
}
const seatAt = (w: World, site: ClassSite, row: number, k: number): readonly [number, number] => { const p = site.rows[row - 1], n = of(CLASS.row, w); return [p.x + (k - (n - 1) / 2) * CLASS.apart, p.y]; };
function seatRows(w: World, site: ClassSite): void {
  for (let row = 1; row <= 3; row++) for (let k = 0; k < of(CLASS.row, w); k++) pupil(w, row, k, ...seatAt(w, site, row, k));
}
function pupil(w: World, row: number, place: number, x: number, y: number): number {
  const i = spawnEnemy(w, ARCH.pupil, x, y, { face: 0.25 });
  if (i >= 0) { w.klass!.row[i] = row; w.klass!.place[i] = place; }
  return i;
}
/** Where a pupil who isn't after anybody goes: to their place on the bench, or the bell's. */
export function classRest(w: World, site: ClassSite, i: number): Rest | undefined {
  const q = w.klass!, row = rowOf(w, i);
  if (!row || row === ROW.late) return undefined;
  if (row === ROW.bell) return [site.bell.x, site.bell.y, 1, 0.25];
  const [x, y] = seatAt(w, site, row, q.place[i]);
  return [x, y, 1, 0.25];
}
function goTo(w: World, phase: number): void { const st = w.klass!.state; st[S.phase] = phase; st[S.t] = 0; st[S.away] = st[S.down] = 0; }

// ---- round one: the lesson ----

/** Ticks into the turn of the row that casts now. */
const turnInto = (w: World): number => { const st = w.klass!.state; return st[S.beat] - T(CLASS.lesson.first) - (st[S.turn] - 1) * T(CLASS.lesson.turn); };
const inRow = (w: World, row: number): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (rowOf(w, i) === row) out.push(i); return out; };
const dark = (w: World, row: number): boolean => (w.klass!.state[S.closed] & (1 << row)) !== 0;
const party = (w: World): number[] => { const out: number[] = []; for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && isHere(w, s)) out.push(s); return out; };
/** A row winds up: each of them marks the ground by a wizard, two of a row at the same one side by side across the way to him. `skip`: how far on in the party they begin. */
function rowAims(w: World, row: number, skip: number): void {
  const q = w.klass!, b = w.bodies, foes = party(w), them = inRow(w, row);
  if (!foes.length || dark(w, row)) return;
  const n = new Array<number>(foes.length).fill(0), who = them.map((_, k) => { const f = (k + skip) % foes.length; return [f, n[f]++] as const; });
  them.forEach((i, k) => {
    const [f, nth] = who[k], t = foes[f], dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy) || 1, off = (nth - (n[f] - 1) / 2) * CLASS.lesson.spread;
    q.tx[i] = b.x[t] - (dy / d) * off; q.ty[i] = b.y[t] + (dx / d) * off; q.was[i] = b.hp[i]; q.cast[i] = canAct(w, i) ? 1 : 0;
  });
}
const specs: SpellSpec[] = [];
export const rowSpec = (row: number): SpellSpec => (specs[row] ??= row === ROW.water ? compile(['water'], 'place') : row === ROW.cold ? compile(['cold', 'cold'], 'place') : compile(['earth'], 'force'));
const PF_POWER = [0, CLASS.lesson.power.water, CLASS.lesson.power.cold, CLASS.lesson.power.earth];
/** Those of the class who wind up go on; a hit breaks one off, and as the time comes the rest cast. */
function tickCasts(w: World): void {
  const q = w.klass!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!q.cast[i] || q.road[i]) continue;
    const row = rowOf(w, i);
    if (!row || row > 3 || !canAct(w, i) || b.hp[i] < q.was[i] - CLASS.lesson.hits) { q.cast[i] = 0; continue; }
    const face = atan2Turns(q.ty[i] - b.y[i], q.tx[i] - b.x[i]);
    b.face[i] = face;
    if (++q.cast[i] <= T(CLASS.lesson.winds)) continue;
    q.cast[i] = 0;
    fireSpell(w, i, rowSpec(row), face, q.tx[i], q.ty[i], 0, { scale: PF_POWER[row], lasts: 0.25 });
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], x2: q.tx[i], y2: q.ty[i], ev: EV.pupilCasts, look: ROW_EL[row] });
  }
}
/** A row casts together or not at all: does it fall out of step, its rods dark, or half of it broken off or gone? */
const rowFails = (w: World, row: number): boolean => dark(w, row) || inRow(w, row).filter((i) => w.klass!.cast[i] > 0).length * 2 <= of(CLASS.row, w);
function lesson(w: World, site: ClassSite): void {
  const q = w.klass!, st = q.state, l = CLASS.lesson, foes = party(w);
  const winds = T(l.winds), both = st[S.party] >= l.both;
  if (st[S.open]) { goesOn(w, himselfNext(w), CLASS.himself.every); return; } // (they watch him do it, and then what other classes would have done that are closed)
  st[S.beat]++;
  const row = Math.floor((st[S.beat] - T(l.first)) / T(l.turn)) + 1;
  if (row < 1) return;
  if (row > 3) {
    st[S.turn] = st[S.turn2] = 0;
    if (st[S.beat] < T(l.first) + 3 * T(l.turn) + T(l.rests) || st[S.self]) return;
    // (the next time round; whoever has gone from a row is made up for by one more, from up the ramp)
    st[S.beat] = T(l.first) - 1; st[S.cycles]++;
    for (let r = 1; r <= 3; r++) if (!dark(w, r)) refill(w, site, r);
    return;
  }
  const into = turnInto(w);
  if (st[S.turn] !== row) {
    st[S.turn] = row; st[S.turn2] = both ? (row % 3) + 1 : 0;
    say(w, SAYS.row + row, true);
    rowAims(w, row, st[S.cycles]);
    if (st[S.turn2]) rowAims(w, st[S.turn2], st[S.cycles] + Math.ceil(foes.length / 2));
    return;
  }
  // (asked just before they would cast: a row hit in time doesn't)
  if (into === winds - 2 && !st[S.self]) { const lost = rowFails(w, row) ? row : st[S.turn2] && rowFails(w, st[S.turn2]) ? st[S.turn2] : 0; if (lost) himself(w, lost); }
}
function refill(w: World, site: ClassSite, row: number): void {
  const q = w.klass!, n = of(CLASS.row, w), has = inRow(w, row);
  if (has.length >= n) return;
  for (let k = 0; k < n; k++) if (!has.some((i) => q.place[i] === k)) { const p = site.late[(row + k) % site.late.length]; pupil(w, row, k, p.x, p.y); return; }
}
/** He does row `row`'s step himself, with no Shield. */
function himself(w: World, row: number): void {
  const st = w.klass!.state;
  opens(w, CLASS.himself.open); stopCasts(w);
  st[S.self] = row; st[S.selfT] = 0;
  say(w, SAYS.himself, !(st[S.cycles] % 3));
}
const own: SpellSpec[] = [];
const ownSpec = (row: number): SpellSpec => (own[row] ??= row === ROW.water ? compile(['water', 'water'], 'place') : row === ROW.cold ? compile(['cold', 'cold'], 'force') : compile(['earth', 'earth'], 'force'));
/** With his Shield down he doesn't stop at one spell: `row` is the next (0: none), every `every` s, once the last is done and while there is time for it. */
function goesOn(w: World, row: number, every: number): void {
  const st = w.klass!.state;
  if (row && !st[S.self] && st[S.open] > T(1.6) && st[S.open] % T(every) === 0) { st[S.self] = row; st[S.selfT] = 0; }
}
/** Of the steps after this turn's, one that he has nobody left for, and then the other: 0 while no other class is closed. */
function himselfNext(w: World): number {
  const st = w.klass!.state, left = [1, 2].map((k) => ((st[S.turn] - 1 + k) % 3) + 1).filter((r) => dark(w, r));
  return left.length ? left[Math.floor(st[S.open] / T(CLASS.himself.every)) % left.length] : 0;
}
/** The nearest wizard to him, and u to them: -1 for nobody. */
function nearestTo(w: World, i: number): [number, number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (const s of party(w)) { const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (d < bd) { bd = d; best = s; } }
  return [best, bd];
}
/** His own casting of step `st[S.self]`: Water where they stand, a spray of Cold that follows, a big rock. */
function tickSelf(w: World): void {
  const q = w.klass!, { state: st, at } = q, b = w.bodies, i = st[S.vidar] - 1, h = CLASS.himself, row = st[S.self];
  if (!row || i < 0) return;
  const winds = T(h.winds), [t] = nearestTo(w, i);
  if (t < 0) { st[S.self] = 0; return; }
  if (!canAct(w, i) && st[S.selfT] < winds) return; // (a stun holds him up. Were he broken off, Lightning would keep him from ever casting)
  const n = st[S.selfT]++;
  const to = atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]);
  if (n < winds) {
    if (!n) { b.ai[i] = AI.windup; w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.castBegins, who: i, x: b.x[i], y: b.y[i], x2: b.x[t], y2: b.y[t], amount: h.winds, look: ROW_EL[row] }); }
    b.face[i] = at[A.face] = to; at[A.ax] = b.x[t]; at[A.ay] = b.y[t];
    return;
  }
  b.ai[i] = AI.approach;
  if (row === ROW.cold) {
    if (n >= winds + T(h.sprays) || !canAct(w, i)) { st[S.self] = 0; return; }
    const step = h.turns / 60;
    at[A.face] += Math.max(-step, Math.min(step, angleDiff(to, at[A.face]))); b.face[i] = at[A.face];
    channelTick(w, i, ownSpec(row), at[A.face], { x: b.x[i], y: b.y[i], t: n - winds, power: h.power, end: (x, y) => { at[A.ax] = x; at[A.ay] = y; } });
    return;
  }
  if (row === ROW.water) for (const s of party(w)) fireSpell(w, i, ownSpec(row), to, b.x[s], b.y[s], 0, { scale: h.power, lasts: 0.5 });
  else throwRock(w, i, t, h.rock);
  st[S.self] = 0;
}
/** A big rock at wizard t, from him. */
function throwRock(w: World, i: number, t: number, power: number): void {
  const b = w.bodies, f = atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]);
  b.face[i] = f;
  fireSpell(w, i, ownSpec(ROW.earth), f, b.x[t], b.y[t], 1, { scale: power / 2 });
}

// ---- round two: the place he prepared ----

/** Where his turrets, glyphs and walls are, u from the crystal: the first turrets for few wizards. */
const TURRETS: readonly (readonly [number, number, number])[] = [[-8.5, 6.5, EL.earth], [8.5, 5.5, EL.cold], [0, 11, EL.fire]];
const GLYPHS: readonly (readonly [number, number, number])[] = [[-4, 7, EL.fire], [4.6, 7.4, EL.lightning], [-11.5, 1, EL.cold], [11, -0.5, EL.fire], [0.4, 13.4, EL.lightning]];
const WALLS: readonly (readonly [number, number, number, number])[] = [[-8.6, 9.4, -5.2, 10.2], [5.4, 9.8, 8.8, 8.8], [-13, -3.6, -11.6, -1.2], [12.6, -4, 11.6, -1.6]];
const NAMES: Readonly<Record<number, 'earth' | 'cold' | 'fire' | 'lightning'>> = { [EL.earth]: 'earth', [EL.cold]: 'cold', [EL.fire]: 'fire', [EL.lightning]: 'lightning' };
function prepares(w: World, site: ClassSite): void {
  const q = w.klass!, st = q.state, i = st[S.vidar] - 1, c = site.crystal;
  q.at[A.poolMax] = CLASS.place.pool * of(CLASS.party, w); q.at[A.pool] = q.at[A.poolMax];
  TURRETS.slice(0, of(CLASS.turrets, w)).forEach(([x, y, el]) => castStructure(w, i, compile(['sigil', NAMES[el]], 'force'), 0.25, c.x + x, c.y + y, c.x + x, c.y + y));
  GLYPHS.forEach(([x, y, el]) => castStructure(w, i, compile(['sigil', NAMES[el]], 'place'), 0.25, c.x + x, c.y + y, c.x + x, c.y + y));
  for (const [x1, y1, x2, y2] of WALLS) setPane(w, TERRAIN, WALL.rock, c.x + x1, c.y + y1, c.x + x2, c.y + y2, 999, EL.earth);
  st[S.bell] = pupil(w, ROW.bell, 0, site.bell.x, site.bell.y) + 1; st[S.ring] = T(CLASS.place.first);
  say(w, SAYS.prepared);
}
function place(w: World, site: ClassSite): void {
  const q = w.klass!, { state: st, at } = q, p = CLASS.place, i = st[S.vidar] - 1, dv = w.devices;
  if (st[S.open]) {
    // his mind is off them: his turrets are silent, and he throws what he has
    for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] === DEVICE.turret && dv.owner[k] === i) { dv.timer[k] = Math.max(dv.timer[k], 2); dv.chan[k] = 0; }
    goesOn(w, (st[S.broke] + Math.floor(st[S.open] / T(p.rocks))) % 2 ? ROW.earth : ROW.cold, p.rocks);
  } else if (at[A.pool] <= 0) { st[S.broke]++; opens(w, p.open, true); say(w, SAYS.broke); }
  else if (w.clock[0] - st[S.hit] > T(p.mends)) at[A.pool] = Math.min(at[A.poolMax], at[A.pool] + p.mend / 60);
  // the bell: the next of them come down, from the benches while there are any
  const ringer = st[S.bell] - 1;
  if (ringer < 0 || !living(w, ringer) || rowOf(w, ringer) !== ROW.bell) { st[S.bell] = 0; return; }
  if (!canAct(w, ringer) || --st[S.ring] > 0) return;
  st[S.ring] = T(p.rings);
  w.events.push({ tick: w.clock[0], kind: 'note', who: ringer, x: w.bodies.x[ringer], y: w.bodies.y[ringer], ev: EV.classBell });
  const about = inRow(w, ROW.late).length, room = of(CLASS.late, w) - about;
  for (let n = 0; n < Math.min(room, 1 + Math.floor(st[S.party] / 2)); n++) {
    const from = [1, 2, 3].flatMap((r) => inRow(w, r))[0];
    if (from !== undefined) { q.row[from] = ROW.late; q.cast[from] = 0; continue; }
    const at0 = site.late[(st[S.cycles]++) % site.late.length];
    pupil(w, ROW.late, 0, at0.x, at0.y);
  }
}

// ---- round three: everything he knows ----

function does(w: World, what: number): void { const st = w.klass!.state; st[S.does] = what; st[S.doesT] = 0; }
/** The element that has hurt him most, 0 for none: never Arcane, which no ward stops. */
function mostUsed(w: World): number {
  const at = w.klass!.at;
  let best = 0;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.arcane && id !== EL.life && at[A.used + id] > (best ? at[A.used + best] : 0)) best = id;
  return best;
}
function everything(w: World, site: ClassSite): void {
  const q = w.klass!, { state: st, at } = q, a = CLASS.all, b = w.bodies, i = st[S.vidar] - 1, n = st[S.doesT]++, foes = party(w);
  tickChalk(w, i);
  if (i < 0 || !foes.length) return;
  const [t] = nearestTo(w, i);
  // he walks round the crystal between his spells
  if (st[S.does] === KNOWS.wards || st[S.does] === KNOWS.rocks) {
    const ang = 0.25 + st[S.spot] * 0.27, gx = site.crystal.x + cosTurns(ang) * a.ring, gy = site.crystal.y + sinTurns(ang) * a.ring, d = len(gx - b.x[i], gy - b.y[i]), u = Math.min(d, (a.pace * BODY.pace) / 60);
    if (d > 0.05 && canAct(w, i)) { b.x[i] += ((gx - b.x[i]) / d) * u; b.y[i] += ((gy - b.y[i]) / d) * u; if (st[S.does] === KNOWS.wards) b.face[i] = atan2Turns(gy - b.y[i], gx - b.x[i]); }
  }
  switch (st[S.does]) {
    case KNOWS.wards:
      if (!n) { const was = st[S.ward]; st[S.ward] = mostUsed(w); for (let id = 0; id <= N_EL; id++) at[A.used + id] *= 0.4; if (st[S.ward] && st[S.ward] !== was) { if (st[S.cycles] || st[S.t] > T(STANDS)) say(w, SAYS.ward, true); w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.vidarWards, look: st[S.ward] }); } }
      if (n >= T(a.wards)) does(w, KNOWS.rocks);
      return;
    case KNOWS.rocks: {
      const each = T(a.every), k = Math.floor(n / each);
      if (k >= a.rocks) { does(w, KNOWS.chalk); return; }
      const f = foes[(k + st[S.cycles]) % foes.length];
      if (n % each < each - 4) b.face[i] = atan2Turns(b.y[f] - b.y[i], b.x[f] - b.x[i]);
      b.ai[i] = AI.windup;
      if (n % each === each - 1) { b.ai[i] = AI.approach; if (canAct(w, i)) throwRock(w, i, f, a.rock); }
      return;
    }
    case KNOWS.chalk:
      if (!n) for (let k = 0; k < a.falls; k++) {
        // one by each of them, the rest between them and him: what falls is what they can stand behind
        const f = foes[k % foes.length], far = k < foes.length ? 0 : 0.35, ang = ((k * 0.618034 + st[S.cycles] * 0.31) % 1), r = k < foes.length ? 1.2 : 3.4;
        at[A.chalk + 2 * k] = b.x[f] + (b.x[i] - b.x[f]) * far + cosTurns(ang) * r; at[A.chalk + 2 * k + 1] = b.y[f] + (b.y[i] - b.y[f]) * far + sinTurns(ang) * r;
        st[S.chalk + k] = T(a.chalk) + k * 8;
      }
      if (n >= T(a.chalk) + 8 * a.falls) { does(w, KNOWS.glow); say(w, SAYS.hide); w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.vidarGlows, amount: a.glow, look: EL.arcane }); }
      return;
    case KNOWS.glow:
      if (n < T(a.glow)) return;
      lets(w, i);
      does(w, KNOWS.spent); st[S.ward] = 0; say(w, SAYS.spent, st[S.cycles] % 2 === 0);
      return;
    default:
      if (t >= 0) b.face[i] = atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]);
      if (n >= T(a.spent)) { st[S.cycles]++; st[S.spot]++; does(w, KNOWS.wards); }
  }
}
const blast = compile(['arcane', 'arcane'], 'area');
/** All his Arcane at once: whoever has nothing between them and him takes it. */
function lets(w: World, i: number): void {
  const b = w.bodies, a = CLASS.all;
  for (const s of party(w)) {
    if (len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > a.blast || !clearLine(w, b.x[i], b.y[i], b.x[s], b.y[s], b.team[i])) continue;
    strikes(w, i, s, blast, a.burst);
  }
  w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], amount: a.blast, ev: EV.vidarBlast, look: EL.arcane });
}
/** A spell of his lands on wizard s alone. */
function strikes(w: World, i: number, s: number, spec: SpellSpec, power: number): void { const p = spellPayload(spec), d = Math.max(1e-6, len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i])); hit(w, s, p, hitOpts(p, i, power, (w.bodies.x[s] - w.bodies.x[i]) / d, (w.bodies.y[s] - w.bodies.y[i]) / d)); }
const boulder = compile(['earth'], 'force');
/** Whoever a block has come down on is shoved out from under it, `need` u from its middle: to the side away from him if there is room, where they stand behind it. False if they have none. */
function aside(w: World, i: number, s: number, x: number, y: number, need: number): boolean {
  const b = w.bodies;
  if (Math.max(Math.abs(b.x[s] - x), Math.abs(b.y[s] - y)) >= need) return true;
  const away = atan2Turns(y - b.y[i], x - b.x[i]), side = (k: number): [number, number] => { const a = away + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.125, c = cosTurns(a), d = sinTurns(a), out = need / Math.max(Math.abs(c), Math.abs(d)); return [x + c * out, y + d * out]; };
  const room = [0, 1, 2, 3, 4, 5, 6, 7].map(side).find(([px, py]) => canStand(w, px, py, s) && clearLine(w, x, y, px, py, b.team[i]));
  if (!room) return false;
  [b.x[s], b.y[s]] = room; b.kx[s] = b.ky[s] = 0;
  return true;
}
/** Chalk on its way down lands: it hurts whoever stands there, and lies there for a while, for anybody to stand behind. */
function tickChalk(w: World, i: number): void {
  const { state: st, at } = w.klass!, b = w.bodies, a = CLASS.all;
  for (let k = 0; k < a.falls; k++) {
    if (!st[S.chalk + k] || --st[S.chalk + k] > 0) continue;
    const x = at[A.chalk + 2 * k], y = at[A.chalk + 2 * k + 1];
    for (const s of party(w)) if (len(b.x[s] - x, b.y[s] - y) < a.chalkR) strikes(w, i, s, boulder, a.chalkHurts);
    w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, amount: a.chalkR, ev: EV.chalkLands });
    const h = CLASS.all.block;
    let caught = false;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && !aside(w, i, s, x, y, h + b.r[s] + 0.15)) caught = true;
    if (caught) continue; // (no way out from under it: it breaks to dust on them)
    for (const [x1, y1, x2, y2] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) setPane(w, i, WALL.rock, x + x1, y + y1, x + x2, y + y2, 90, EL.earth);
  }
}

// ---- once a tick ----

/** The round is won: he can lose no more in it, and everything stands still for what he sees. */
function roundOver(w: World, site: ClassSite): void {
  const q = w.klass!, { state: st, at } = q, was = st[S.phase], i = st[S.vidar] - 1, b = w.bodies;
  st[S.self] = st[S.open] = st[S.turn] = st[S.turn2] = 0; stopCasts(w);
  for (let k = 0; k < CLASS.all.falls; k++) st[S.chalk + k] = 0;
  dropDome(w, false);
  raise(w);
  b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.wet[i] = b.chill[i] = 0; b.ai[i] = AI.approach;
  st[S.slices] = was;
  if (was === CLASS_PHASE.lesson) {
    b.x[i] = site.saws.x; b.y[i] = site.saws.y; b.face[i] = 0;
    goTo(w, CLASS_PHASE.place); recount(w); raiseDome(w, site); prepares(w, site);
    momentNow(w, 'slides', i);
  } else if (was === CLASS_PHASE.place) {
    const dv = w.devices;
    for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] && dv.owner[k] === i) dv.type[k] = DEVICE.none;
    b.x[i] = site.saws.x; b.y[i] = site.saws.y; b.face[i] = 0.75;
    goTo(w, CLASS_PHASE.all); recount(w); does(w, KNOWS.wards);
    momentNow(w, 'runs', i);
    say(w, SAYS.know);
  } else {
    goTo(w, CLASS_PHASE.won); st[S.ward] = 0; b.hp[i] = 1; at[A.hp] = 0;
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.vidarBroken });
    momentNow(w, 'staffBreaks', i);
    say(w, SAYS.end);
  }
}
const raise = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && isHere(w, s)) { if (w.bodies.downed[s]) getUp(w, s, 1); forgetFall(w, s); } };
/** The class has dropped its books: off they run, up the ramps and away. */
export function classFlees(w: World, site: ClassSite, i: number): Rest | undefined {
  const st = w.klass!.state;
  if (st[S.phase] !== CLASS_PHASE.all && st[S.phase] !== CLASS_PHASE.won) return undefined;
  const b = w.bodies, near = site.late.reduce((p, q) => (len(p.x - b.x[i], p.y - b.y[i]) <= len(q.x - b.x[i], q.y - b.y[i]) ? p : q));
  return [near.x, near.y, 1.4];
}

/** Once a tick. True on the tick the room should begin again. */
export function tickClass(w: World, site: ClassSite): boolean {
  const q = w.klass!, { state: st, at } = q, b = w.bodies;
  st[S.t]++;
  let up = false, near = false, comes = false, played = false, rises = false;
  for (let s = 0; s < MAX_SEATS; s++) { rises ||= !!b.downed[s] && risesAlone(w, s); played ||= here(w, s); }
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) {
    const d = len(b.x[s] - site.crystal.x, b.y[s] - site.crystal.y);
    up = true; near ||= d < CLASS.leaves; comes ||= d < CLASS.begins;
  }
  let i = st[S.vidar] - 1;
  if (i < 0) { setClass(w, site, st[S.phase] || st[S.left]); return false; }
  if (st[S.phase] === CLASS_PHASE.waits) {
    hold(w, site, i);
    pushesOut(w, site);
    // (a spell from afar begins it too)
    let hurt = false;
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) hurt ||= rowOf(w, j) > 0 && b.hp[j] < b.maxHp[j];
    if (!comes && !hurt) return false;
    // (whoever has come or gone since the class sat down: as many sit there as this party meets)
    const were = st[S.party]; recount(w);
    if (hurt || st[S.party] !== were) setClass(w, site, st[S.left]);
    goTo(w, st[S.left]);
    if (st[S.left] === CLASS_PHASE.lesson) say(w, SAYS.walled); else if (st[S.left] === CLASS_PHASE.place) prepares(w, site); else { dropDome(w, false); does(w, KNOWS.wards); say(w, SAYS.know); }
    return false;
  }
  if (st[S.phase] === CLASS_PHASE.won) {
    hold(w, site, i, false);
    if (st[S.t] === T(5) && !w.trip) say(w, SAYS.gaute); // (on a land he walks out and says it himself: bystanders.ts)
    gone(w, site);
    return st[S.t] > T(CLASS.won);
  }
  st[S.away] = near || !up ? 0 : st[S.away] + 1; st[S.down] = allDown(w) || (!up && !rises) ? st[S.down] + 1 : 0;
  // (on a land it is the road that gets a party up again: trip.ts)
  if ((st[S.down] > T(CLASS.down) && !w.trip) || st[S.away] > T(CLASS.away)) { if (!w.trip) raise(w); setClass(w, site, st[S.phase]); return false; }
  if (st[S.phase] !== CLASS_PHASE.all) tickDome(w, site);
  const floor = Math.max(0, at[A.max] * (1 - CLASS.share * st[S.phase]));
  if (!vidarShut(w, i)) at[A.hp] = Math.max(floor, Math.min(at[A.hp], b.hp[i] - 1));
  if (at[A.hp] <= floor + 1e-6) { roundOver(w, site); i = st[S.vidar] - 1; } else {
    if (st[S.phase] === CLASS_PHASE.lesson) lesson(w, site); else if (st[S.phase] === CLASS_PHASE.place) place(w, site); else { everything(w, site); gone(w, site); }
    tickCasts(w); tickSelf(w);
  }
  if (st[S.phase] !== CLASS_PHASE.won) { b.maxHp[i] = at[A.max]; b.hp[i] = at[A.hp] + 1; }
  hold(w, site, i, st[S.phase] < CLASS_PHASE.all);
  return false;
}
/** He stands where he is (`saws`: by the crystal), whatever pushes him; behind his Shield nothing sticks to him either. */
function hold(w: World, site: ClassSite, i: number, saws = true): void {
  if (i < 0) return;
  const b = w.bodies;
  b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  if (saws) { b.x[i] = site.saws.x; b.y[i] = site.saws.y; if (shieldUp(w)) { b.face[i] = 0; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.wet[i] = b.chill[i] = 0; } }
}
/** Those who have got away are gone. */
function gone(w: World, site: ClassSite): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (rowOf(w, i) && (w.klass!.state[S.t] > T(12) || site.late.some((p) => len(p.x - b.x[i], p.y - b.y[i]) < 1.2))) b.kind[i] = KIND.none;
}
/** s a moment takes, for whoever waits for one. */
export const slidesFor = MOMENTS.slides.s;
