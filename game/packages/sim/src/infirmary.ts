/**
 * The infirmary (docs/campaign/01-opening; the stop beat by beat: tools/infirmary-review/rounds/play-plan.html): just
 * outside the academy's main gate on the battery road, where the wounded wait under tents round a well choked by vines.
 *
 *   ARRIVE   you come in with no runes; the well and the glyph lines it feeds are choked and dark
 *   CUT      vine knots round the well's cage and along the first stretch of each line: blows cut them (the blade).
 *            A knot's thorns scratch whoever hits it, lightly at the well, harder on the lines.
 *   LIFE     the well's last knot frees it: it relights faintly and Life spills into everyone (the party learns Life,
 *            CAMPAIGN.life runes, and carries it on to the battery). Your first cast: heal yourself.
 *   RELIGHT  each line relights once the well is free and its own knots are cut (the client draws it: vineLevel).
 *
 * The knots are the room's markers vine-<group>-<k> (written by tools/kit/trace_plan.py's _vine_knots): the group is
 * `well`, or a glyph line's scene id without its `glyph-` (the client's overgrowth and glyph ids are the scene ids).
 * Everything is state in w.inf and runs inside step(), so it rolls back and replays like the rest. Nobody dies here: no
 * encounter runs, so a wizard at 0 hp gets up whole (effects.ts tickHealth).
 */
import { ARCH } from './archetypes';
import { CAMPAIGN } from './config';
import { gatesLeaveTo, type Gate } from './court';
import { hitEvent } from './payload';
import { EL, N_EL } from './elements';
import type { Checkpoint } from './mode';
import type { RoomDef } from './room';
import { spawnEnemy } from './spawn';
import { EV, KIND, MAX_BODIES, MAX_SEATS, unlock, type Infirmary, type World } from './world';

/** The main gate back up to the courtyard comes in by its east gate; the battery (no gate marker yet) at its starts. */
export const INFIRMARY_GATES: readonly Gate[] = [['gate-court', 'court', 'gate-battery'], ['gate-battery', 'battery']];
/** Where the party is going now: the first gate someone stands in, or undefined. */
export const infirmaryLeaveTo = gatesLeaveTo(INFIRMARY_GATES);

export const INF = {
  /** A knot's hp: three bare-staff Strikes (ARMS.blowDmg.staff), two Heavies. */
  knotHp: 12,
  knotR: 0.45,
  /** What a knot's thorns do to whoever hits it: a scratch at the well (no Life yet to heal it), more on the lines. */
  scratch: 2, thorn: 8,
} as const;

/** w.inf.state slots. */
export const IS = {
  /** The first tick has laid the knots. */
  laid: 0,
  /** The well is free: Life has come. */
  life: 1,
} as const;
const IS_LEN = 2;

export function newInfirmary(): Infirmary {
  return { state: new Int32Array(IS_LEN), tag: new Uint8Array(MAX_BODIES) };
}

/** The vine groups, in the room's marker order (the well first if it has knots): what each knot's tag (index + 1) names. */
export function vineGroups(def: RoomDef): string[] {
  const out: string[] = [];
  for (const m of def.markers) {
    const g = /^vine-(.+)-\d+$/.exec(m.id)?.[1];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}
/** The scene id a group's vines are drawn under (overgrowth.ts, kit-glyph.ts): the well's set piece, or a glyph line. */
export const vineSceneId = (group: string): string => (group === 'well' ? 'well' : `glyph-${group}`);

/** Knots of group index g still standing. */
function standing(w: World, g: number): number {
  const b = w.bodies, t = w.inf!.tag;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && t[i] === g + 1) n++;
  return n;
}
/** Knots group index g started with. */
const total = (w: World, g: number): number => { const name = vineGroups(w.def)[g]; return w.def.markers.filter((m) => m.id.startsWith(`vine-${name}-`)).length; };

/**
 * How overgrown each group is now, by the scene id the client draws it under: 1 choked, 0 cut clear. A line is lit when
 * its level is 0 and the well is free (lineLit).
 */
export function vineLevels(w: World): Record<string, number> {
  const out: Record<string, number> = {};
  if (!w.inf) return out;
  const laid = w.inf.state[IS.laid] === 1;   // before the first tick lays the knots, everything is still choked
  vineGroups(w.def).forEach((name, g) => { const n = total(w, g); out[vineSceneId(name)] = !laid ? 1 : n ? standing(w, g) / n : 0; });
  return out;
}
/** Is the line (a group name, not `well`) relit: the well free and its own knots cut? */
export const lineLit = (w: World, group: string): boolean => {
  if (!w.inf || !w.inf.state[IS.life]) return false;
  const g = vineGroups(w.def).indexOf(group);
  return g < 0 || standing(w, g) === 0;
};
export const wellFree = (w: World): boolean => !!w.inf && w.inf.state[IS.life] === 1;

/** The first tick (or a checkpoint): a knot on every vine marker, but those of groups already cut. */
function layOut(w: World, cut: readonly string[] = []): void {
  const groups = vineGroups(w.def), inf = w.inf!;
  for (const m of w.def.markers) {
    const g = /^vine-(.+)-\d+$/.exec(m.id)?.[1];
    if (!g || cut.includes(g)) continue;
    const i = spawnEnemy(w, ARCH.vine, m.x, m.y, { hp: INF.knotHp, r: INF.knotR });
    if (i >= 0) inf.tag[i] = groups.indexOf(g) + 1;
  }
  inf.state[IS.laid] = 1;
}

/** The infirmary each tick, before nav and the enemies. */
export function tickInfirmary(w: World): void {
  if (!w.inf!.state[IS.laid]) layOut(w);
}

/** Last in the step, so it sees every blow of the tick: thorns, and the well coming free. */
export function lateInfirmary(w: World): void {
  const inf = w.inf!, b = w.bodies, groups = vineGroups(w.def), wellG = groups.indexOf('well');
  for (const e of w.events) {
    if (e.kind !== 'hit' || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || e.who < MAX_SEATS || e.who >= MAX_BODIES) continue;
    const g = inf.tag[e.who] - 1;
    if (g < 0 || b.kind[e.src] !== KIND.wizard || b.hp[e.src] <= 0) continue;
    const dmg = g === wellG ? INF.scratch : INF.thorn;
    b.hp[e.src] = Math.max(0, b.hp[e.src] - dmg);
    hitEvent(w, e.src, dmg, EL.life, -1);
  }
  // the well's last knot cut: it relights, and Life spills into everyone here
  if (!inf.state[IS.life] && wellG >= 0 && standing(w, wellG) === 0) freeWell(w);
}

/** The well is free: Life for the party, full in everyone here, and its burst at the well. */
function freeWell(w: World): void {
  w.inf!.state[IS.life] = 1;
  unlock(w, EL.life, CAMPAIGN.life);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.seats.runes[s * N_EL + EL.life - 1] = CAMPAIGN.life;
  const m = w.def.markers.find((k) => k.id === 'well');
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: m?.x ?? 0, y: m?.y ?? 0, amount: 1, look: EL.life, ev: EV.infuse, text: 'life' });
}

/** Where the infirmary can be started from (?at=): the beginning, the well just freed, every line cleared. */
export const INFIRMARY_CHECKPOINTS: readonly Checkpoint[] = [
  { id: 'start', name: 'Into the infirmary', apply: () => {} },
  { id: 'free', name: 'The well cut free', apply: (w) => { layOut(w, ['well']); freeWell(w); } },
  { id: 'lit', name: 'Every line relit', apply: (w) => { layOut(w, vineGroups(w.def)); freeWell(w); } },
];
/** The last checkpoint this world has passed. */
export const infirmaryReached = (w: World): string => (!wellFree(w) ? 'start' : vineGroups(w.def).every((g) => g === 'well' || lineLit(w, g)) ? 'lit' : 'free');
