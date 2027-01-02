/**
 * Walk B's ambush: the opening's first goblins, on the lawn between the infirmary and the battery (the marker
 * `ambush-b`). An academy soldier is set on by a scrum of goblins while others hack at the trees beside the lawn; the
 * party can fight, heal him, or both. 1 + 2n goblins for n wizards, on the encounter director (director.ts):
 *
 * He stands with his back to a lamp post by the road and holds that spot, the goblins in an arc in front of him.
 * Out of health he goes down where he is and stays, calling for help, until Life gets him to his feet; a fallen man is
 * left alone, and whoever was on him turns on the party for good. why: design/2026-12-24-room-to-save-the-soldier
 *
 *   scrum (n + 1): dart in at the soldier one at a time and hop back (the jab order). When a wizard comes within peelAt of it, n of them (the one nearest each wizard
 *     first) peel off to fight the party.
 *   skulkers (n): busy at their spot until they've been in view seenFor s, or one of them is hit; then they fight the
 *     party.
 *   If the soldier falls, the scrum goes for the party.
 *
 * It starts as the first wizard comes near, just before the soldier is on screen, and happens once. Nothing waits on it:
 * the soldier can be left lying, and a party that walks away leaves it behind. Healed, he starts and says so (once); with the
 * goblins down he thanks the party, and as soon as he is well he runs off to the infirmary's camp, down the road the
 * party came up. Still hurt, he waits for somebody to heal him. why: design/2026-12-23-the-healed-run-off. Its state is w.ambush, not w.enc, which is the battery's fight in the same world.
 * Design: docs/explorations/2026-12-18-walk-b-ambush.md. why: code/2026-12-22-lawn-ambush
 */
import { ARCH } from './archetypes';
import { BODY, DIRECTOR, T } from './config';
import { groupHit, groupSeen, joinGroup, ORDER, peel, resetDirector, setOrder, tickRules, wizardCount, wizardNearGroup, type Rule } from './director';
import { len } from './geom';
import { markerOf, type MarkerDef, type RoomDef } from './room';
import { spawnAlly, spawnEnemy } from './spawn';
import { infirmaryWell } from './infirmary';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { DOWN, WAY, onScreen } from './wayside';
import { KIND, MAX_BODIES, MAX_SEATS, type Ambush, type World } from './world';

/** The director's groups an ambush uses. */
export const AMBUSH_GROUP = { scrum: 0, skulk: 1, party: 2 } as const;

/** Where an ambush's bodies start, from the soldier's spot (u). */
export interface AmbushLayout {
  /** The scrum's ring round the soldier. */
  readonly ring: number;
  /** Which side of him they come from (turns): they start there and jab from there. Default: they ring him and stay on him. */
  readonly front?: number;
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
  const front = l.front;
  if (front === undefined) setOrder(w, G.scrum, ORDER.body, { body: soldier });
  else { setOrder(w, G.scrum, ORDER.jab, { body: soldier, face: front }); w.bodies.face[soldier] = front; }
  setOrder(w, G.skulk, ORDER.busy, { at: [sx, sy], face: l.face });
  setOrder(w, G.party, ORDER.party);
  const goblin = (gx: number, gy: number, g: number): void => {
    const i = spawnEnemy(w, ARCH.swarmer, gx, gy);
    if (i >= 0) { joinGroup(w, i, g); onGoblin?.(i); }
  };
  for (let k = 0; k <= n; k++) { const a = front === undefined ? k / (n + 1) : front + (k - n / 2) * DIRECTOR.jabSpread; goblin(x + cosTurns(a) * l.ring, y + sinTurns(a) * l.ring, G.scrum); }
  for (let k = 0; k < n; k++) { const o = k - (n - 1) / 2; goblin(sx + l.line[0] + o * l.step[0], sy + l.line[1] + o * l.step[1], G.skulk); }
  return soldier;
}

export const AMBUSH = {
  /** The soldier's spot, from the marker: just west of the lamp post at the road's edge, up the screen from the ramp's head. */
  soldier: [5, -2.4],
  /** He is already hurt and holds them more than he kills them: left alone he goes down, helped he stands. The goblins come from the west, off the road. The skulkers hack at the lilacs' trunks on the lawn's west edge, on screen with the soldier. */
  layout: { ring: 6, front: 0.5, skulk: [-15.2, 4.4], face: 0.5, line: [0, 0], step: [0, 1.3], soldierHp: 0.85, soldierDmg: 0.35, soldierPerWizard: 0.25 } as AmbushLayout,
  /** It starts with a wizard within this box of the soldier's spot (u, across and up or down): a little past the screen's edge. */
  startW: 34, startH: 26,
  /** u from the scrum at which a wizard draws goblins off it; s in view before the skulkers turn on the party. */
  peelAt: 7, seenFor: 3,
  /** A goblin drawn this far from the soldier's spot (u) turns back, and fights again once it's within `backAt` of it. */
  leash: 40, backAt: 25,
  /** A body with no wizard this near (u) is gone: the party left it behind. Past the start box's corner; for a goblin turned back, just off screen. */
  leaveAt: 50, lostAt: 30,
  /** The share of his health at which he is well enough to go; s from then till he says where to, and till he sets off; and his pace (times his own). */
  well: 0.8, says: 2.9, off: 4.2, run: 2.3,
  /** u from him within which a goblin is one he strikes at: he holds his spot and doesn't go after them. */
  guard: 1.8,
  /** Fallen, he gets up at this share of his health, and takes this long about it (s); s till he calls, and calls again. */
  mended: 0.4, rises: 0.6, asks: 1.2, asksAgain: 12,
  /** Nobody stays down within this of the soldier's spot (u), even with the battery's fight begun. */
  ground: 30,
} as const;

/**
 * w.ambush.state slots: AMBUSH_PHASE; the tick the soldier gave his thanks (0: he hasn't); the tick a wizard first healed
 * him, and the seat that last did, plus one; ticks since the goblins were down and he well (0: not yet); how many of the
 * way's points (RAMP, then wayside.ts DOWN) he has passed, and ticks on the way to the next; ticks he has lain fallen, and
 * those he still needs to get up.
 */
export const AS = { phase: 0, thanks: 1, healed: 2, by: 3, well: 4, leg: 5, legT: 6, sat: 7, rising: 8 } as const;
export const AMBUSH_PHASE = { waiting: 0, fight: 1, over: 2 } as const;
/** w.ambush.tag: what a body is in the ambush. */
export const ATAG = { none: 0, goblin: 1, soldier: 2 } as const;

/** The director's group of the goblins that turned back (AMBUSH.leash). */
const BACK = 3;
const RULES = ambushRules(AMBUSH.peelAt, AMBUSH.seenFor);

/** From the lawn down the upper ramp to the ledge with the bench, where DOWN begins (the room's u). */
const RAMP: readonly (readonly [number, number])[] = [[318, -20], [320, -8], [321, 8], [319.4, 10.8], [312, 11], [290, 12], [284, 12.5], [282.8, 15]];

export const newAmbush = (): Ambush => ({ state: new Int32Array(9), tag: new Uint8Array(MAX_BODIES) });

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

/** The ambush's soldier, up or fallen, or -1 (the party left him behind while he stood). */
export function ambushSoldier(w: World): number {
  if (w.ambush) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.ambush.tag[i] === ATAG.soldier && w.bodies.kind[i] === KIND.ally) return i;
  return -1;
}

/** Is body i the ambush's soldier? */
export const isLawnSoldier = (w: World, i: number): boolean => !!w.ambush && w.ambush.tag[i] === ATAG.soldier && w.bodies.kind[i] === KIND.ally;
/** Does he lie fallen, or is he getting up? Nothing harms him then, and nobody goes for him. */
export const soldierFallen = (w: World): boolean => !!w.ambush && (w.ambush.state[AS.sat] > 0 || w.ambush.state[AS.rising] > 0);

/** Out of health (Mode.spares keeps him at the last of it) he goes down where he is; Life gets him up. */
function tickFallen(w: World): void {
  const st = w.ambush!.state, b = w.bodies, i = ambushSoldier(w);
  if (i < 0) return;
  if (st[AS.rising] > 0) { st[AS.rising]--; b.burn[i] = b.burnPool[i] = 0; return; }
  if (!st[AS.sat]) {
    if (b.hp[i] > 1) return;
    setOrder(w, AMBUSH_GROUP.scrum, ORDER.party);
  }
  b.burn[i] = b.burnPool[i] = 0; // (nothing harms him down there, fire neither)
  if (b.hp[i] < b.maxHp[i] * AMBUSH.mended) { st[AS.sat]++; b.down[i] = T(1); return; } // (floored: enemies.ts leaves him be)
  st[AS.sat] = 0;
  st[AS.rising] = b.down[i] = T(AMBUSH.rises);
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

/** The way to the infirmary's camp, in the room's u: down the lawn to the ramp the party came up by, then as the hurt on the road go. */
function roadPoint(w: World, k: number): readonly [number, number] {
  const well = infirmaryWell(w.def)!, d = k - RAMP.length;
  return d < 0 ? RAMP[k] : [well.x + DOWN[d][0], well.y + DOWN[d][1]];
}

/** Is the soldier on his way to the camp? */
export const soldierOff = (w: World): boolean => !!w.ambush && w.ambush.state[AS.well] >= T(AMBUSH.off);
/** Is he about to go? His word on where to is due. */
export const soldierGoing = (w: World): boolean => !!w.ambush && w.ambush.state[AS.well] >= T(AMBUSH.says) && w.ambush.state[AS.well] < T(AMBUSH.says + 1) && ambushSoldier(w) >= 0;
/** May the soldier go for enemy t: one that has come in at him, or any once he is on his way. */
export const soldierMinds = (w: World, i: number, t: number): boolean => soldierOff(w) || len(w.bodies.x[t] - w.bodies.x[i], w.bodies.y[t] - w.bodies.y[i]) <= AMBUSH.guard;

/** Where body i walks to if it is the soldier (EnemyRules.allyPost): the spot he holds, then the way to the camp. */
export function soldierPost(w: World, i: number): [number, number] | undefined {
  if (!isLawnSoldier(w, i)) return undefined;
  if (!soldierOff(w)) return ambushAt(w.def);
  const [x, y] = roadPoint(w, w.ambush!.state[AS.leg]);
  return [x, y];
}
/** Is body i the soldier on his way? He is in nobody's way then (Mode.passes). */
export const soldierPasses = (w: World, i: number): boolean => soldierOff(w) && w.ambush!.tag[i] === ATAG.soldier;

/** The goblins are down: the soldier turns to whoever healed him, and once he is well, sets off; out of everybody's sight he is gone. */
function tickLeaving(w: World): void {
  const st = w.ambush!.state, b = w.bodies, i = ambushSoldier(w), by = st[AS.by] - 1;
  if (i < 0 || !infirmaryWell(w.def) || soldierFallen(w)) return;
  if (st[AS.well] || b.hp[i] >= AMBUSH.well * b.maxHp[i]) st[AS.well]++;
  if (!soldierOff(w)) {
    if (by >= 0 && w.seats.active[by]) b.face[i] = atan2Turns(b.y[by] - b.y[i], b.x[by] - b.x[i]);
    return;
  }
  if (!onScreen(w, b.x[i], b.y[i])) { b.kind[i] = KIND.none; return; }
  b.speedMult[i] = AMBUSH.run;
  const [x, y] = roadPoint(w, st[AS.leg]);
  if (len(b.x[i] - x, b.y[i] - y) < WAY.there || ++st[AS.legT] > T(WAY.patience / BODY.pace)) {
    st[AS.legT] = 0;
    if (st[AS.leg] < RAMP.length + DOWN.length - 1) st[AS.leg]++;
  }
}

/** Last in the step: has a wizard healed the soldier? */
export function lateAmbush(w: World): void {
  const st = w.ambush!.state, i = ambushSoldier(w);
  if (i < 0) return;
  for (const e of w.events) {
    if (e.kind !== 'heal' || e.who !== i || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || !e.amount) continue;
    if (!st[AS.healed]) st[AS.healed] = w.clock[0];
    st[AS.by] = e.src + 1;
  }
}
/** Has a wizard healed him within the last second for the first time? */
export const soldierStartled = (w: World): boolean => !!w.ambush && w.ambush.state[AS.healed] > 0 && w.clock[0] - w.ambush.state[AS.healed] < T(1) && ambushSoldier(w) >= 0;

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
    // (a fallen man stays where he lies)
    if (!(a.tag[i] === ATAG.soldier && soldierFallen(w)) && !seatNear(w, i, b.grp[i] === BACK ? AMBUSH.lostAt : AMBUSH.leaveAt)) { b.kind[i] = KIND.none; continue; }
    if (a.tag[i] !== ATAG.goblin) continue;
    goblins++;
    const off = len(b.x[i] - x, b.y[i] - y);
    if (off > AMBUSH.leash) joinGroup(w, i, BACK);
    else if (b.grp[i] === BACK && off < AMBUSH.backAt) joinGroup(w, i, AMBUSH_GROUP.party);
  }
  tickFallen(w);
  if (st[AS.phase] === AMBUSH_PHASE.fight) {
    tickRules(w, RULES);
    if (!goblins) st[AS.phase] = AMBUSH_PHASE.over;
  }
  if (st[AS.phase] !== AMBUSH_PHASE.over) return;
  // he thanks them once he is on his feet
  if (!st[AS.thanks] && ambushSoldier(w) >= 0 && !soldierFallen(w)) st[AS.thanks] = w.clock[0];
  tickLeaving(w);
}

/** Does the soldier's thanks still show, `s` seconds after he gave it? */
export const ambushThanks = (w: World, s: number): boolean => !!w.ambush && w.ambush.state[AS.thanks] > 0 && w.clock[0] - w.ambush.state[AS.thanks] < T(s) && ambushSoldier(w) >= 0;
