/**
 * The infirmary (docs/campaign/01-opening; the stop beat by beat: tools/infirmary-review/rounds/play-plan.html): just
 * outside the academy's main gate on the battery road, where the wounded wait under tents round a well choked by vines.
 *
 *   ARRIVE   you come in with no runes; the well and the glyph lines it feeds are choked and dark
 *   CUT      vine knots in front of the well and one on each line that feeds a north tent: blows cut them (the blade).
 *            A knot's thorns scratch whoever hits it: lightly, and once Life has come, harder on the lines.
 *   LIFE     the well's last knot frees it: it relights faintly and Life spills into everyone (the party learns Life,
 *            CAMPAIGN.life runes, and carries it on to the battery). Your first cast: heal yourself.
 *   RELIGHT  the two lines that feed the north tents are held by a thick knot each: cut it and those tents' healing
 *            stations mend whoever lies in them (tents.ts). The other vined lines relight by themselves, one after
 *            another (INF.relight), once the well is free.
 *
 * The knots are the room's markers vine-<group>-<k> (written by tools/kit/trace_plan.py's _vine_knots): the group is
 * `well`, or a glyph line's scene id without its `glyph-` (the client's overgrowth and glyph ids are the scene ids). A
 * line that relights by itself has the markers too, for where its vines are, but no knots are laid on them. The well's knots
 * all stand on the camera's side of it, two of them on the thick arms along two of those lines (ARMS): an arm falls with its knot.
 * why: code/2026-12-22-knots-you-can-see
 * In the opening's one world the markers are `infirmary--<id>` and the scene ids `infirmary.<id>`, and the knots are
 * laid once a wizard comes near the well (atInfirmary). why: code/2026-12-21-infirmary-in-the-one-world
 * Then the hurt come to its light, and you choose whom to heal (patients.ts).
 * Everything is state in w.inf and runs inside step(), so it rolls back and replays like the rest. Nobody dies here: no
 * encounter runs, so a wizard at 0 hp gets up whole (effects.ts tickHealth).
 */
import { ARCH } from './archetypes';
import { CAMPAIGN, T } from './config';
import { gatesLeaveTo, type Gate } from './court';
import { hitEvent } from './payload';
import { EL, N_EL } from './elements';
import { len } from './geom';
import type { Checkpoint } from './mode';
import { markerOf, type MarkerDef, type RoomDef } from './room';
import { spawnEnemy } from './spawn';
import { latePatients, newPatients } from './patients';
import { tickWayOn } from './way-on';
import { lateWayside, newWayside } from './wayside';
import { wellHeld } from './yard-gate';
import { EV, KIND, MAX_BODIES, MAX_SEATS, alive, runeMax, unlock, type Infirmary, type World } from './world';

/** The main gate back up to the courtyard comes in by its east gate; the battery (no gate marker yet) at its starts. */
export const INFIRMARY_GATES: readonly Gate[] = [['gate-court', 'court', 'gate-battery'], ['gate-battery', 'battery']];
/** Where the party is going now: the first gate someone stands in, or undefined. */
export const infirmaryLeaveTo = gatesLeaveTo(INFIRMARY_GATES);

export const INF = {
  /** A knot's hp: three bare-staff Strikes (ARMS.blowDmg.staff), two Heavies. */
  knotHp: 12,
  knotR: 0.45,
  /** A tent line's one knot is thicker: the vines of the whole line draw back as it is cut. */
  lineR: 0.7,
  /** What a knot's thorns do to whoever hits it: a scratch at the well, and on a line too until Life has come to heal it; then more on the lines, whose two knots cost about half a wizard's health. */
  scratch: 2, thorn: 8,
  /** u from the well: in a world of several places, the knots are laid once a wizard is this near. */
  arriveReach: 40,
  /** s after the well is free that the first of the lines with no knots relights, and s between them. */
  relight: { first: 4, gap: 3 },
  /** s with a wizard within `hintNear` u of the well and no blow on its knots, before each of them is shown the way to the nearest one left. */
  hint: 10, hintNear: 16,
} as const;

/** w.inf.state slots. */
export const IS = {
  /** The first tick has laid the knots. */
  laid: 0,
  /** The well is free: Life has come. */
  life: 1,
  /** Ticks since then, up to IS_FREE_MAX. */
  free: 2,
  /** Ticks since a blow last landed on one of the well's knots, while a wizard is near it, up to INF.hint. */
  quiet: 3,
  /** 0 while the road up is shut, then 1 and the ticks since it opened (way-on.ts). */
  road: 4,
  /** Ticks nobody has set off up the open road, up to WAY_ON.hint; -1 once somebody has. */
  stay: 5,
  /** Who by the well says where next: their place in PATIENTS plus one, picked as the road opens. */
  guide: 6,
} as const;
const IS_LEN = 7, IS_FREE_MAX = T(90);

/** The vined lines that relight by themselves, in order. */
const BY_THEMSELVES = ['tents-e', 'greenhouse', 'purifier'];
/** The well's knots that stand on a thick arm of its vines: the line the arm lies along, and the knot's number (marker vine-well-<k>). */
const ARMS: Readonly<Record<string, number>> = { greenhouse: 2, 'tents-e': 3 };
/** Do knots hold this group: the well, or a line that feeds a tent (tents.ts)? */
const knotted = (group: string): boolean => !BY_THEMSELVES.includes(group);

export function newInfirmary(): Infirmary {
  return { state: new Int32Array(IS_LEN), tag: new Uint8Array(MAX_BODIES), ...newPatients(), ...newWayside() };
}

/** A marker's vine group (`vine-<group>-<k>`, in the one world `infirmary--vine-<group>-<k>`), or undefined. */
const groupOf = (id: string): string | undefined => /^(?:infirmary--)?vine-(.+)-\d+$/.exec(id)?.[1];
/** The vine groups, in the room's marker order (the well first if it has knots): what each knot's tag (index + 1) names. */
export const vineGroups = (def: RoomDef): string[] => vineMarks(def).names;
// the last room asked about: a room's markers never change, and these are asked every tick and every frame
let last: { def: RoomDef; names: string[]; marks: MarkerDef[][] } | undefined;
/** The room's vine groups in marker order, and each one's markers. */
function vineMarks(def: RoomDef): { names: string[]; marks: MarkerDef[][] } {
  if (last?.def === def) return last;
  const names: string[] = [], marks: MarkerDef[][] = [];
  for (const m of def.markers) {
    const g = groupOf(m.id);
    if (!g) continue;
    if (!names.includes(g)) { names.push(g); marks.push([]); }
    marks[names.indexOf(g)].push(m);
  }
  last = { def, names, marks };
  return last;
}
/** One group's markers. */
const marksOf = (def: RoomDef, group: string): MarkerDef[] => vineMarks(def).marks[vineMarks(def).names.indexOf(group)] ?? [];
/** Does this room have the infirmary in it (vines to cut)? */
export const hasInfirmary = (def: RoomDef): boolean => def.markers.some((m) => groupOf(m.id) !== undefined);
/** The well's marker. */
export const infirmaryWell = (def: RoomDef): MarkerDef | undefined => markerOf(def, 'infirmary--well') ?? markerOf(def, 'well');
/** What the infirmary's pieces are named under in the drawn scene: nothing in its own room, `infirmary.` in the one world. */
export const infirmaryScenePrefix = (def: RoomDef): string => (markerOf(def, 'infirmary--well') ? 'infirmary.' : '');
/** The scene id a group's vines are drawn under (overgrowth.ts, kit-glyph.ts): the well's set piece, or a glyph line. */
export const vineSceneId = (def: RoomDef, group: string): string => infirmaryScenePrefix(def) + (group === 'well' ? 'well' : `glyph-${group}`);
/** Is a wizard near enough the well for the infirmary's lesson? */
export function atInfirmary(w: World): boolean {
  const well = w.inf && infirmaryWell(w.def);
  if (!well) return false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && alive(w, i) && len(w.bodies.x[i] - well.x, w.bodies.y[i] - well.y) < INF.arriveReach) return true;
  }
  return false;
}

/** Is wizard i in the infirmary's grounds (no downing there, even with the battery's fight begun)? */
export function inInfirmary(w: World, i: number): boolean {
  const well = w.inf && infirmaryWell(w.def);
  return !!well && len(w.bodies.x[i] - well.x, w.bodies.y[i] - well.y) < INF.arriveReach;
}

/** Knots of group index g still standing. */
function standing(w: World, g: number): number {
  const b = w.bodies, t = w.inf!.tag;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && t[i] === g + 1) n++;
  return n;
}
/** Knots group index g started with. */
const total = (w: World, g: number): number => vineMarks(w.def).marks[g].length;

/**
 * How overgrown each group is now, by the scene id the client draws it under: 1 choked, 0 clear. A line can be clear and
 * still dark: the arms fall with their knots, before the well is free (lineLit says when a line is lit).
 */
export function vineLevels(w: World): Record<string, number> {
  const out: Record<string, number> = {};
  if (!w.inf) return out;
  const laid = w.inf.state[IS.laid] === 1;   // before the first tick lays the knots, everything is still choked
  vineGroups(w.def).forEach((name, g) => { out[vineSceneId(w.def, name)] = !laid ? 1 : name === 'well' ? standing(w, g) / total(w, g) : name in ARMS ? wellKnots(w)[ARMS[name]].left : knotted(name) ? knotLeft(w, g) : lineLit(w, name) ? 0 : 1; });
  return out;
}
/** Is the line (a group name, not `well`) relit: the well free, and its own knots cut or, with none, its turn come? */
export const lineLit = (w: World, group: string): boolean => {
  if (!w.inf || !w.inf.state[IS.life]) return false;
  if (!knotted(group)) return w.inf.state[IS.free] >= T(INF.relight.first + INF.relight.gap * Math.max(0, BY_THEMSELVES.indexOf(group)));
  const g = vineGroups(w.def).indexOf(group);
  return g < 0 || standing(w, g) === 0;
};
export const wellFree = (w: World): boolean => !!w.inf && w.inf.state[IS.life] === 1;

/** Is body t one of the knots that hold the well? */
export const wellKnot = (w: World, t: number): boolean => !!w.inf && w.inf.tag[t] > 0 && vineGroups(w.def)[w.inf.tag[t] - 1] === 'well';

/** One of the well's knots: where it stands, how much of it is left, 0 to 1, and the line whose arm it holds, if any. */
export interface WellKnot { x: number; y: number; left: number; arm?: string }
/** The well's knots, by their marker's number: whole until they are laid, gone once it is free. */
export function wellKnots(w: World): WellKnot[] {
  const inf = w.inf, b = w.bodies;
  if (!inf) return [];
  const g = vineGroups(w.def).indexOf('well') + 1, laid = inf.state[IS.laid] === 1;
  const out = marksOf(w.def, 'well').map((m, k): WellKnot => ({ x: m.x, y: m.y, left: laid || wellFree(w) ? 0 : 1, arm: Object.keys(ARMS).find((line) => ARMS[line] === k) }));
  if (!laid || wellFree(w)) return out;
  // knots are rooted, so a standing one is exactly on its marker
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || inf.tag[i] !== g) continue;
    const k = out.find((o) => Math.abs(b.x[i] - o.x) < 0.05 && Math.abs(b.y[i] - o.y) < 0.05);
    if (k) k.left = Math.max(0, b.hp[i]) / INF.knotHp;
  }
  return out;
}
/** Where wizard i is pointed while the party has stopped cutting: the nearest of the well's knots left, or undefined. */
export function knotHint(w: World, i: number): WellKnot | undefined {
  const well = w.inf && infirmaryWell(w.def), b = w.bodies;
  if (!well || wellFree(w) || w.inf!.state[IS.quiet] < T(INF.hint) || !w.seats.active[i] || !alive(w, i) || len(b.x[i] - well.x, b.y[i] - well.y) > INF.hintNear) return undefined;
  let best: WellKnot | undefined, d = Infinity;
  for (const k of wellKnots(w)) { const l = len(k.x - b.x[i], k.y - b.y[i]); if (k.left > 0 && l < d) { d = l; best = k; } }
  return best;
}
/** Counts the quiet at the well since the last blow on its knots; none runs while they take no blow yet (wellHeld). */
function tickQuiet(w: World, hit: boolean): void {
  const well = infirmaryWell(w.def)!, st = w.inf!.state, b = w.bodies;
  if (hit || wellHeld(w)) { st[IS.quiet] = 0; return; }
  if (st[IS.quiet] >= T(INF.hint)) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && alive(w, i) && len(b.x[i] - well.x, b.y[i] - well.y) < INF.hintNear) { st[IS.quiet]++; return; }
  }
}

/** The one knot on each line that has one: the line's group, where the knot stands, and how much of it is left (as wellKnots). */
export function lineKnots(w: World): (WellKnot & { group: string })[] {
  if (!w.inf) return [];
  const laid = w.inf.state[IS.laid] === 1;
  return vineGroups(w.def).flatMap((group, g) => (group === 'well' || !knotted(group) ? [] : [{ group, ...lineSpot(w.def, group), left: laid ? knotLeft(w, g) : 1 }]));
}
/** Where a line's one knot stands: amid its markers. */
function lineSpot(def: RoomDef, group: string): { x: number; y: number } {
  const own = marksOf(def, group);
  return { x: own.reduce((sum, o) => sum + o.x, 0) / own.length, y: own.reduce((sum, o) => sum + o.y, 0) / own.length };
}

/** How much of a line's one knot is left, 0 to 1. */
function knotLeft(w: World, g: number): number {
  const b = w.bodies, t = w.inf!.tag;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && t[i] === g + 1) return Math.max(0, b.hp[i]) / INF.knotHp;
  return 0;
}

/** The first tick (or a checkpoint): a knot on each of the well's markers and one amid each tent line's, but on groups already cut. */
function layOut(w: World, cut: readonly string[] = []): void {
  const groups = vineGroups(w.def), inf = w.inf!;
  for (const m of w.def.markers) {
    const g = groupOf(m.id);
    if (!g || !knotted(g) || cut.includes(g)) continue;
    if (g !== 'well' && m !== w.def.markers.find((o) => groupOf(o.id) === g)) continue;
    const { x, y } = g === 'well' ? m : lineSpot(w.def, g);
    const i = spawnEnemy(w, ARCH.vine, x, y, { hp: INF.knotHp, r: g === 'well' ? INF.knotR : INF.lineR });
    if (i >= 0) inf.tag[i] = groups.indexOf(g) + 1;
  }
  inf.state[IS.laid] = 1;
}

/** The infirmary each tick, before nav and the enemies. */
export function tickInfirmary(w: World): void {
  if (!w.inf!.state[IS.laid]) layOut(w);
}

/** Body slot i was taken by someone new: neither a knot nor a patient of ours any more. */
export function forgetBody(w: World, i: number): void {
  const inf = w.inf!, k = inf.slot.indexOf(i), way = inf.waySlot.indexOf(i);
  inf.tag[i] = 0;
  if (k >= 0) inf.slot[k] = -1;
  if (way >= 0) inf.waySlot[way] = -1;
}

/** Last in the step, so it sees every blow of the tick: thorns, and the well coming free. */
export function lateInfirmary(w: World): void {
  lateWayside(w);
  if (!w.inf!.state[IS.laid]) return; // no knots laid yet: none standing doesn't mean the well is cut free
  const inf = w.inf!, b = w.bodies, groups = vineGroups(w.def), wellG = groups.indexOf('well');
  let struck = false;
  for (const e of w.events) {
    if (e.kind !== 'hit' || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || e.who < MAX_SEATS || e.who >= MAX_BODIES) continue;
    const g = inf.tag[e.who] - 1;
    if (g < 0 || b.kind[e.src] !== KIND.wizard || b.hp[e.src] <= 0) continue;
    struck ||= g === wellG;
    // (nobody can heal a scratch before Life has come, so until then every knot costs what the well's do)
    const dmg = g === wellG || !inf.state[IS.life] ? INF.scratch : INF.thorn;
    b.hp[e.src] = Math.max(0, b.hp[e.src] - dmg);
    hitEvent(w, e.src, dmg, EL.life, -1);
  }
  if (!inf.state[IS.life]) tickQuiet(w, struck);
  if (inf.state[IS.life] && inf.state[IS.free] < IS_FREE_MAX) inf.state[IS.free]++;
  // the well's last knot cut: it relights, and Life spills into everyone here
  if (!inf.state[IS.life] && wellG >= 0 && standing(w, wellG) === 0) freeWell(w);
  latePatients(w);
  tickWayOn(w);
}

/** The well is free: Life for the party, full in everyone here, and its burst at the well. */
function freeWell(w: World): void {
  w.inf!.state[IS.life] = 1;
  unlock(w, EL.life, CAMPAIGN.life);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.seats.runes[s * N_EL + EL.life - 1] = runeMax(w, s, EL.life);
  const m = infirmaryWell(w.def);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: m?.x ?? 0, y: m?.y ?? 0, amount: 1, look: EL.life, ev: EV.infuse, text: 'life' });
}

/** Where the infirmary can be started from (?at=): the beginning, the well just freed, every line cleared. */
export const INFIRMARY_CHECKPOINTS: readonly Checkpoint[] = [
  { id: 'start', name: 'Into the infirmary', apply: () => {} },
  { id: 'free', name: 'The well cut free', apply: (w) => { layOut(w, ['well']); freeWell(w); } },
  { id: 'lit', name: 'Every line relit', apply: (w) => { layOut(w, vineGroups(w.def)); freeWell(w); w.inf!.state[IS.free] = w.inf!.state[IS.road] = IS_FREE_MAX; } },
];
/** The last checkpoint this world has passed. */
export const infirmaryReached = (w: World): string => (!wellFree(w) ? 'start' : vineGroups(w.def).every((g) => g === 'well' || lineLit(w, g)) ? 'lit' : 'free');
