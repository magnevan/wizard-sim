/**
 * The encounter director's first tier above each enemy's own loop: groups and orders. An enemy (or an ally) can belong
 * to a group (bodies.grp, -1: none); the encounter gives a group an order, a goal, and each member carries it out with
 * its own moves (enemies.ts). An ordered body follows its order instead of the mode's enemy rules; a body with no group,
 * or in a group with no order, fights the nearest foe as ever.
 *
 *   party: fight the nearest wizard still up.
 *   body:  fight one given body (the soldier); once it's dead, the nearest foe (the party, as the default).
 *   busy:  keep busy at a spot: walk there and wind up at nothing, over and over (a wall, a fence, a door).
 *   flee:  walk to a spot and stand there.
 *   jab:   stand off one given body in an arc on one side of it, dart in one at a time, strike, and hop back.
 *
 * Triggers are plain queries the encounter's rules ask (wizardNear, groupSeen, groupHit, groupSize), and `peel` moves
 * bodies between groups. Rules (`Rule`) fire once each, latched in dir.fired. No standing rules (attacker caps, squad
 * movement, pressure smoothing) yet: each comes only once a playtest asks for it.
 * Design: docs/explorations/2026-12-18-enemy-director.md. why: code/2026-12-18-encounter-director
 */
import { DIRECTOR, T } from './config';
import { len } from './geom';
import { KIND, MAX_SEATS, type World } from './world';

export const MAX_GROUPS = 8;
export const ORDER = { none: 0, party: 1, body: 2, busy: 3, flee: 4, jab: 5 } as const;
export const ORDER_NAME = ['none', 'party', 'body', 'busy', 'flee', 'jab'] as const;

/** The director's state: one entry per group. */
export interface Director {
  /** ORDER, per group. */
  order: Uint8Array;
  /** A body or jab order's body (-1: none or dead). */
  body: Int16Array;
  /** A busy or flee order's spot, which way a busy group faces, and which side of its body a jab group stands (turns). */
  x: Float64Array; y: Float64Array; face: Float64Array;
  /** The tick the group's order was given (groupHit counts hits from then on). */
  since: Int32Array;
  /** Ticks, in all, that any member has been in a wizard's view (groupSeen). */
  seen: Int32Array;
  /** [0]: which of the encounter's rules have fired, one bit each. */
  fired: Int32Array;
}

export const newDirector = (): Director => ({
  order: new Uint8Array(MAX_GROUPS), body: new Int16Array(MAX_GROUPS).fill(-1),
  x: new Float64Array(MAX_GROUPS), y: new Float64Array(MAX_GROUPS), face: new Float64Array(MAX_GROUPS).fill(0.25),
  since: new Int32Array(MAX_GROUPS), seen: new Int32Array(MAX_GROUPS), fired: new Int32Array(1),
});

export interface OrderOpts {
  /** body, jab: the body to fight. */
  body?: number;
  /** busy, flee: the spot. */
  at?: readonly [number, number];
  /** busy: which way they face; jab: which side of the body they stand (turns; default 0.25, south). */
  face?: number;
}

/** Give group g an order. */
export function setOrder(w: World, g: number, order: number, o: OrderOpts = {}): void {
  const d = w.dir;
  d.order[g] = order; d.body[g] = o.body ?? -1;
  d.x[g] = o.at?.[0] ?? 0; d.y[g] = o.at?.[1] ?? 0; d.face[g] = o.face ?? 0.25;
  d.since[g] = w.clock[0];
}

/** Body i joins group g (-1: no group). */
export function joinGroup(w: World, i: number, g: number): void { w.bodies.grp[i] = g; }

/** Clears every group, order and fired rule (an encounter starting over). Bodies keep no group. */
export function resetDirector(w: World): void {
  const d = w.dir;
  d.order.fill(0); d.body.fill(-1); d.x.fill(0); d.y.fill(0); d.face.fill(0.25); d.since.fill(0); d.seen.fill(0); d.fired[0] = 0;
  w.bodies.grp.fill(-1);
}

const isMember = (w: World, i: number, g: number): boolean => w.bodies.grp[i] === g && (w.bodies.kind[i] === KIND.enemy || w.bodies.kind[i] === KIND.ally);
const wizardUp = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];

/** Members of group g standing. */
export function groupSize(w: World, g: number): number {
  let n = 0;
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (isMember(w, i, g)) n++;
  return n;
}

/** Wizards in the world, up or not: what an encounter's counts scale with. */
export function wizardCount(w: World): number {
  let n = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++;
  return n;
}

/** Is a wizard still up within d of (x, y)? */
export function wizardNear(w: World, x: number, y: number, d: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (wizardUp(w, s) && len(w.bodies.x[s] - x, w.bodies.y[s] - y) <= d) return true;
  return false;
}

/** Is a wizard still up within d of any member of group g? */
export function wizardNearGroup(w: World, g: number, d: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (isMember(w, i, g) && wizardNear(w, b.x[i], b.y[i], d)) return true;
  return false;
}

/** Has group g been in a wizard's view for `s` seconds in all? */
export const groupSeen = (w: World, g: number, s: number): boolean => w.dir.seen[g] >= T(s);

/** Has a member of group g been hurt since its order was given? */
export function groupHit(w: World, g: number): boolean {
  const b = w.bodies, since = w.dir.since[g];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (isMember(w, i, g) && b.lastHit[i] > 0 && b.lastHit[i] >= since) return true;
  return false;
}

/**
 * Moves k bodies of group `from` to group `to` (which carries its own order): the member nearest each wizard still up,
 * the wizards taken in seat order and round again while k lasts; ties go to the lower body index. Returns how many moved.
 */
export function peel(w: World, from: number, to: number, k: number): number {
  const b = w.bodies;
  let moved = 0;
  for (let round = 0; moved < k; round++) {
    let any = false;
    for (let s = 0; s < MAX_SEATS && moved < k; s++) {
      if (!wizardUp(w, s)) continue;
      let best = -1, bd = Infinity;
      for (let i = MAX_SEATS; i < b.kind.length; i++) {
        if (!isMember(w, i, from)) continue;
        const d = len(b.x[i] - b.x[s], b.y[i] - b.y[s]);
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) return moved;
      b.grp[best] = to; moved++; any = true;
    }
    if (!any) return moved; // nobody up to peel toward
  }
  return moved;
}

/** One trigger and what it does, fired once (the encounter's rules, in order; at most 31). */
export interface Rule {
  readonly id: string;
  readonly when: (w: World) => boolean;
  readonly then: (w: World) => void;
}

/** Asks each rule that hasn't fired yet, in order, and fires those whose trigger holds. */
export function tickRules(w: World, rules: readonly Rule[]): void {
  const f = w.dir.fired;
  for (let k = 0; k < rules.length && k < 31; k++) {
    if (f[0] & (1 << k) || !rules[k].when(w)) continue;
    f[0] |= 1 << k;
    rules[k].then(w);
  }
}

/** Has rule `k` of the encounter's rules fired? */
export const ruleFired = (w: World, k: number): boolean => (w.dir.fired[0] & (1 << k)) !== 0;

/**
 * Each tick, before the mode's director: counts the ticks each ordered group is in view (a member within DIRECTOR.view
 * of a wizard still up), and drops a body order whose body is gone (spawnBody drops it too, when the slot is reused).
 */
export function tickDirector(w: World): void {
  const d = w.dir, b = w.bodies;
  for (let g = 0; g < MAX_GROUPS; g++) {
    if (!d.order[g]) continue;
    const t = d.body[g];
    if (t >= 0 && (b.kind[t] === KIND.none || (b.kind[t] !== KIND.wizard && b.hp[t] <= 0))) d.body[g] = -1; // a downed wizard can get up: isPrey skips them meanwhile
    if (inView(w, g)) d.seen[g]++;
  }
}

function inView(w: World, g: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (!isMember(w, i, g)) continue;
    for (let s = 0; s < MAX_SEATS; s++) if (wizardUp(w, s) && Math.abs(b.x[i] - b.x[s]) <= DIRECTOR.viewHalfW && Math.abs(b.y[i] - b.y[s]) <= DIRECTOR.viewHalfH) return true;
  }
  return false;
}
