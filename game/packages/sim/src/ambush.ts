/**
 * Walk B's ambush: the opening's first goblins, on the lawn between the infirmary and the battery (the marker
 * `ambush-b`). An academy soldier is set on by a scrum of goblins while others hack at the trees beside the lawn; the
 * party can fight, heal him, or both. 1 + 2n goblins for n wizards, on the encounter director (director.ts):
 *
 *   scrum (n + 1): fight the soldier. When a wizard comes within peelAt of it, n of them (the one nearest each wizard
 *     first) peel off to fight the party.
 *   skulkers (n): busy at their spot until they've been in view seenFor s, or one of them is hit; then they fight the
 *     party.
 *   If the soldier dies, the scrum goes for the nearest foe: the party.
 *
 * It starts as the first wizard comes near, just before the soldier is on screen, and happens once. Nothing waits on it:
 * the soldier can die, and a party that walks away leaves it behind. If he lives he says thanks (the client's words:
 * ambush-text.ts). Its state is w.ambush, not w.enc, which is the battery's fight in the same world.
 * Design: docs/explorations/2026-12-18-walk-b-ambush.md. why: code/2026-12-22-lawn-ambush
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { groupHit, groupSeen, joinGroup, ORDER, peel, resetDirector, setOrder, tickRules, wizardCount, wizardNearGroup, type Rule } from './director';
import { len } from './geom';
import { markerOf, type MarkerDef, type RoomDef } from './room';
import { spawnAlly, spawnEnemy } from './spawn';
import { cosTurns, sinTurns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type Ambush, type World } from './world';

/** The director's groups an ambush uses. */
export const AMBUSH_GROUP = { scrum: 0, skulk: 1, party: 2 } as const;

/** Where an ambush's bodies start, from the soldier's spot (u). */
export interface AmbushLayout {
  /** The scrum's ring round the soldier. */
  readonly ring: number;
  /** The spot the skulkers keep busy at, and the way they face there (turns). */
  readonly skulk: readonly [number, number];
  readonly face: number;
  /** The skulkers' line: its middle from their spot, and the step from one to the next. */
  readonly line: readonly [number, number];
  readonly step: readonly [number, number];
  /** The soldier's share of his full health as it starts, and his damage multiplier (default: whole, his own). */
  readonly soldierHp?: number;
  readonly soldierDmg?: number;
  /** More full health for him per wizard past the first (a share), as more goblins set on him. */
  readonly soldierPerWizard?: number;
}

/** An ambush's two rules, in order (tickRules). */
export const ambushRules = (peelAt: number, seenFor: number): readonly Rule[] => [
  {
    id: 'peel-off',
    when: (w) => wizardNearGroup(w, AMBUSH_GROUP.scrum, peelAt),
    then: (w) => { peel(w, AMBUSH_GROUP.scrum, AMBUSH_GROUP.party, wizardCount(w)); },
  },
  {
    id: 'skulkers-turn',
    when: (w) => groupSeen(w, AMBUSH_GROUP.skulk, seenFor) || groupHit(w, AMBUSH_GROUP.skulk),
    then: (w) => setOrder(w, AMBUSH_GROUP.skulk, ORDER.party),
  },
];

/** Puts the soldier at (x, y) and the goblins round him, starting the director over. Returns the soldier's body, or -1; `onGoblin` gets each goblin's. */
export function stageAmbush(w: World, x: number, y: number, l: AmbushLayout, onGoblin?: (i: number) => void): number {
  resetDirector(w);
  const n = Math.max(1, wizardCount(w)), G = AMBUSH_GROUP;
  const soldier = spawnAlly(w, ARCH.soldier, x, y, { dmg: l.soldierDmg, hpMult: 1 + (l.soldierPerWizard ?? 0) * (n - 1) });
  if (soldier < 0) return -1;
  if (l.soldierHp) w.bodies.hp[soldier] *= l.soldierHp;
  const sx = x + l.skulk[0], sy = y + l.skulk[1];
  setOrder(w, G.scrum, ORDER.body, { body: soldier });
  setOrder(w, G.skulk, ORDER.busy, { at: [sx, sy], face: l.face });
  setOrder(w, G.party, ORDER.party);
  const goblin = (gx: number, gy: number, g: number): void => {
    const i = spawnEnemy(w, ARCH.swarmer, gx, gy);
    if (i >= 0) { joinGroup(w, i, g); onGoblin?.(i); }
  };
  for (let k = 0; k <= n; k++) { const a = k / (n + 1); goblin(x + cosTurns(a) * l.ring, y + sinTurns(a) * l.ring, G.scrum); }
  for (let k = 0; k < n; k++) { const o = k - (n - 1) / 2; goblin(sx + l.line[0] + o * l.step[0], sy + l.line[1] + o * l.step[1], G.skulk); }
  return soldier;
}

export const AMBUSH = {
  /** The soldier's spot, from the marker: the lawn's edge west of the road, up the screen from the ramp's head. */
  soldier: [-2, -3],
  /** He is already hurt and holds them more than he kills them: left alone he falls, helped he stands. The skulkers hack at the lilacs' trunks on the lawn's west edge, on screen with the soldier. */
  layout: { ring: 6, skulk: [-8.2, 5], face: 0.5, line: [0, 0], step: [0, 1.3], soldierHp: 0.85, soldierDmg: 0.5, soldierPerWizard: 0.25 } as AmbushLayout,
  /** It starts with a wizard within this box of the soldier's spot (u, across and up or down): a little past the screen's edge. */
  startW: 34, startH: 26,
  /** u from the scrum at which a wizard draws goblins off it; s in view before the skulkers turn on the party. */
  peelAt: 7, seenFor: 3,
  /** A goblin drawn this far from the soldier's spot (u) turns back, and fights again once it's within `backAt` of it. */
  leash: 40, backAt: 25,
  /** A body with no wizard this near (u) is gone: the party left it behind. Past the start box's corner; for a goblin turned back, just off screen. */
  leaveAt: 50, lostAt: 30,
  /** Nobody stays down within this of the soldier's spot (u), even with the battery's fight begun. */
  ground: 30,
} as const;

/** w.ambush.state slots: AMBUSH_PHASE, and the tick the soldier gave his thanks (0: he hasn't). */
export const AS = { phase: 0, thanks: 1 } as const;
export const AMBUSH_PHASE = { waiting: 0, fight: 1, over: 2 } as const;
/** w.ambush.tag: what a body is in the ambush. */
export const ATAG = { none: 0, goblin: 1, soldier: 2 } as const;

/** The director's group of the goblins that turned back (AMBUSH.leash). */
const BACK = 3;
const RULES = ambushRules(AMBUSH.peelAt, AMBUSH.seenFor);

export const newAmbush = (): Ambush => ({ state: new Int32Array(2), tag: new Uint8Array(MAX_BODIES) });

const spotOf = (def: RoomDef): MarkerDef | undefined => markerOf(def, 'ambush-b');
/** Does this room have the ambush in it? */
export const hasAmbush = (def: RoomDef): boolean => spotOf(def) !== undefined;
/** The soldier's spot. */
export function ambushAt(def: RoomDef): [number, number] {
  const m = spotOf(def)!;
  return [m.x + AMBUSH.soldier[0], m.y + AMBUSH.soldier[1]];
}

/** Is wizard i on the ambush's ground? */
export function inAmbush(w: World, i: number): boolean {
  if (!w.ambush) return false;
  const [x, y] = ambushAt(w.def);
  return len(w.bodies.x[i] - x, w.bodies.y[i] - y) < AMBUSH.ground;
}

/** The ambush's soldier while he stands, or -1. */
export function ambushSoldier(w: World): number {
  if (w.ambush) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.ambush.tag[i] === ATAG.soldier && w.bodies.kind[i] === KIND.ally) return i;
  return -1;
}

/** Is a wizard still up in the start box? */
function arrived(w: World): boolean {
  const [x, y] = ambushAt(w.def), b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (w.seats.active[s] && !b.downed[s] && Math.abs(b.x[s] - x) <= AMBUSH.startW && Math.abs(b.y[s] - y) <= AMBUSH.startH) return true;
  }
  return false;
}

/** Is any wizard, up or lying downed, within d of body i? */
function seatNear(w: World, i: number, d: number): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) <= d) return true;
  return false;
}

/** The ambush each tick, before nav and the enemies. */
export function tickAmbush(w: World): void {
  const a = w.ambush!, st = a.state, b = w.bodies;
  if (st[AS.phase] === AMBUSH_PHASE.waiting) {
    if (!arrived(w)) return;
    const [x, y] = ambushAt(w.def);
    const soldier = stageAmbush(w, x, y, AMBUSH.layout, (i) => { a.tag[i] = ATAG.goblin; });
    if (soldier >= 0) a.tag[soldier] = ATAG.soldier;
    setOrder(w, BACK, ORDER.flee, { at: [x, y] });
    st[AS.phase] = AMBUSH_PHASE.fight;
    return;
  }
  // a goblin drawn off the lawn turns back, and what the party leaves behind is gone: neither follows it into the
  // battery's fight nor draws that fight's goblins off
  const [x, y] = ambushAt(w.def);
  let goblins = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!a.tag[i] || b.kind[i] === KIND.none) continue;
    if (!seatNear(w, i, b.grp[i] === BACK ? AMBUSH.lostAt : AMBUSH.leaveAt)) { b.kind[i] = KIND.none; continue; }
    if (a.tag[i] !== ATAG.goblin) continue;
    goblins++;
    const off = len(b.x[i] - x, b.y[i] - y);
    if (off > AMBUSH.leash) joinGroup(w, i, BACK);
    else if (b.grp[i] === BACK && off < AMBUSH.backAt) joinGroup(w, i, AMBUSH_GROUP.party);
  }
  if (st[AS.phase] !== AMBUSH_PHASE.fight) return;
  tickRules(w, RULES);
  if (goblins) return;
  st[AS.phase] = AMBUSH_PHASE.over;
  if (ambushSoldier(w) >= 0) st[AS.thanks] = w.clock[0];
}

/** Does the soldier's thanks still show, `s` seconds after he gave it? */
export const ambushThanks = (w: World, s: number): boolean => !!w.ambush && w.ambush.state[AS.thanks] > 0 && w.clock[0] - w.ambush.state[AS.thanks] < T(s) && ambushSoldier(w) >= 0;
