/**
 * The goblins on the way from the main gate to the harbor (docs/campaign/canon.md): what the harbor's people run from. They
 * have walked in over the frozen bay and up the stair, and come at you from two places:
 *
 *   COURT  hard on the heels of the porter and the sister through the courtyard, coming into the world behind them (harbor-folk.ts).
 *   STAIR  up over the edge of the harbor's stair one after another, as the first wizard comes to the head of it.
 *
 * Each is one of three things. FRESH: it runs inward along the people's way, after them, still chilled by the bay's wind, and
 * hits nobody. HUNTS: a wizard has come near, or has hurt one of its lot, and it fights as any goblin; its chill wears
 * off by the usual rule, and till then Water freezes it. GIVES UP: the wizards are all down or far off, gone down to the quay, or where it can't get at them; it runs on
 * inward as before, turns on whoever it meets there, and is gone once nobody sees it. Nobody has to fight them. The people always get away.
 *
 * All of it lives in w.chase. why: design/2026-12-24-the-chase-through-the-court
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { len } from './geom';
import { routeAt } from './guide';
import { HP, SISTER, beside, harborWay, hindmost } from './harbor-folk';
import { chillSlowOf } from './hit';
import { MAIN_PHASE, mainPhase } from './main-gate';
import type { Mode } from './mode';
import { clearWay } from './nav';
import { onScreen } from './patients';
import { spawnEnemy } from './spawn';
import { workAdd } from './work';
import { AI, KIND, MAX_BODIES, MAX_SEATS, type CourtChase, type World } from './world';

export const CHASE = {
  /** How many of them for one wizard, and more for each friend. */
  court: [3, 1], stair: [4, 1],
  /** In the courtyard: u behind the sister that the first runs, and from each to the next; and u to the right of the way, one after another. */
  behind: 2.6, gap: 1.9, sides: [-0.2, 1.3, -1.6],
  /** On the stair: the first wizard is this far west (x) as they set off; u along the way from the quay that the first is then, u from each to the next, and their sides. */
  west: -190, from: 44, apart: 8.5, stairSides: [0.4, -2, 2, -0.8],
  /** How chilled they are till they turn on somebody. */
  chill: 0.75,
  /** u/s they run, the stair's as they come up it; and how much faster for each u they are behind their place after the sister, at most `spurt` faster. */
  pace: 4.6, climbs: 3.4, gains: 1.2, spurt: 1.5,
  /** u from a wizard at which one turns on them (one that comes from below only once it is so many times nearer: the runes' panel hides what is far down the picture), at which it does once another of its lot is hurt, and at which it loses interest. */
  turns: 8, below: 1.5, stirs: 12, loses: 16,
  /** u along the way from the quay (and so much above that before one turns again) below which none of them follows a wizard: the quay's wind and its goblins begin there. */
  low: 24, back: 10,
  /** u along the way from the quay to the head of its stair. */
  top: 57,
  /** s that one hunts without getting `gets` u on or striking before it gives up: there is a railing between them. */
  held: 2, gets: 0.4,
  /** u from a wizard on the stair within which one that is still on its way up keeps the dock worker away; and u from himself at which he waits for a fight to end. */
  near: 40, waits: 14,
} as const;

/** w.chase.state slots: have the courtyard's been laid, and the stair's? */
const CH = { court: 0, stair: 1 } as const;
/** What each is at (w.chase.does); `none`: a body of nobody's here. */
const DOES = { none: 0, fresh: 1, hunts: 2, gaveUp: 3 } as const;
/** w.chase.tag: one's place in its lot + 1, and this much more for the stair's. */
const STAIR = 100;

export const newCourtChase = (): CourtChase => ({ state: new Int32Array(2), tag: new Uint8Array(MAX_BODIES), does: new Uint8Array(MAX_BODIES), x: new Float64Array(MAX_BODIES), y: new Float64Array(MAX_BODIES), held: new Int32Array(MAX_BODIES) });

const theirs = (w: World, i: number): boolean => w.chase!.tag[i] > 0 && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
/** Is body i one of them who is after nobody but the harbor's people? */
export const chases = (w: World, i: number): boolean => !!w.chase && theirs(w, i) && w.chase.does[i] !== DOES.hunts;
/** Does body i run right behind the sister, with its hand out for her? */
export const grasps = (w: World, i: number): boolean => chases(w, i) && w.chase!.tag[i] === 1 && w.harbor!.slot[SISTER] >= 0
  && len(w.bodies.x[i] - w.bodies.x[w.harbor!.slot[SISTER]], w.bodies.y[i] - w.bodies.y[w.harbor!.slot[SISTER]]) < CHASE.behind + 2;

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
/** The nearest wizard on their feet, and how far; -1 with none. */
function nearest(w: World, i: number): [number, number] {
  const b = w.bodies;
  let who = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s) || b.downed[s]) continue;
    const l = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (l < d) { d = l; who = s; }
  }
  return [who, d];
}
/** Has body i come near enough to a wizard, in the picture and with nothing between, to turn on them? */
function meets(w: World, i: number): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    const y = b.y[i] - b.y[s];
    if (isWizard(w, s) && !b.downed[s] && len(b.x[i] - b.x[s], y > 0 ? y * CHASE.below : y) < CHASE.turns && clearWay(w, b.x[i], b.y[i], b.x[s], b.y[s])) return true;
  }
  return false;
}
/** Is a wizard on the stair among them, or about to be? The dock worker keeps off it, and quiet, till then; whoever has run past them all still meets him. */
export function chaseNear(w: World): boolean {
  const c = w.chase, b = w.bodies;
  if (!c) return false;
  for (let s = 0; s < MAX_SEATS; s++) {
    const at = isWizard(w, s) ? routeAt(harborWay, b.x[s], b.y[s]) : Infinity;
    if (at > CHASE.top) continue;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (!theirs(w, i) || c.does[i] === DOES.gaveUp) continue;
      const d = len(b.x[i] - b.x[s], b.y[i] - b.y[s]);
      // (one that has gone by them is off after the people)
      if (d < CHASE.loses || (c.does[i] === DOES.fresh && d < CHASE.near && routeAt(harborWay, b.x[i], b.y[i]) < at)) return true;
    }
  }
  return false;
}
/** Does one of them fight near the point? */
export function chaseAt(w: World, x: number, y: number): boolean {
  if (!w.chase) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (theirs(w, i) && w.chase.does[i] !== DOES.gaveUp && len(w.bodies.x[i] - x, w.bodies.y[i] - y) < CHASE.waits) return true;
  return false;
}
/** None of them, now or later: for a start at the quay or past it. */
export function chaseOver(w: World): void {
  if (!w.chase) return;
  w.chase.state.fill(1);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (theirs(w, i)) w.bodies.kind[i] = KIND.none;
}

const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s)) n++; return Math.max(1, n); };
const count = (w: World, [one, more]: readonly [number, number] | readonly number[]): number => one + more * (party(w) - 1);

function lay(w: World, tag: number, s: number, side: number): void {
  const at = beside(s, side);
  if (s < 0 || onScreen(w, ...at)) return;
  const i = spawnEnemy(w, ARCH.swarmer, ...at);
  if (i < 0) return;
  w.chase!.tag[i] = tag; w.chase!.does[i] = DOES.fresh; w.bodies.chill[i] = CHASE.chill;
}
function layCourt(w: World): void {
  w.chase!.state[CH.court] = 1;
  const s = w.harbor!.s[SISTER] - CHASE.behind;
  for (let k = 0, n = count(w, CHASE.court); k < n; k++) lay(w, k + 1, s - k * CHASE.gap, CHASE.sides[k % CHASE.sides.length]);
}
function layStair(w: World): void {
  w.chase!.state[CH.stair] = 1;
  // (a crowd's later ones come two abreast, so that the last is not half the stair behind)
  const n = count(w, CHASE.stair), gap = Math.min(CHASE.apart, CHASE.from / n);
  for (let k = 0; k < n; k++) lay(w, STAIR + k + 1, CHASE.from - k * gap, CHASE.stairSides[k % CHASE.stairSides.length]);
}
/** Has the first wizard come to the head of the stair? */
function atHead(w: World): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && b.x[s] < CHASE.west && b.x[s] > -220 && b.y[s] > 8) return true;
  return false;
}

export function tickCourtChase(w: World): void {
  const c = w.chase!, b = w.bodies, h = w.harbor!;
  if (mainPhase(w) !== MAIN_PHASE.wide) return;
  if (!c.state[CH.court] && h.phase[SISTER] !== HP.wait) { if (h.phase[SISTER] === HP.run) layCourt(w); else c.state[CH.court] = 1; }
  if (!c.state[CH.stair] && atHead(w)) layStair(w);
  const hit = (i: number): boolean => b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < 3;
  let hurt = 0, n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!c.tag[i]) continue;
    // (one that is killed turns its lot on whoever did it too)
    if (hit(i)) hurt |= c.tag[i] > STAIR ? 2 : 1;
    if (theirs(w, i)) n++;
  }
  if (!n) return;
  workAdd('court chase', n);
  const last = hindmost(w), total = harborWay.s[harborWay.s.length - 1];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!theirs(w, i)) continue;
    const d = nearest(w, i)[1], s = routeAt(harborWay, b.x[i], b.y[i]), lot = c.tag[i] > STAIR ? 2 : 1;
    if (c.does[i] === DOES.hunts) {
      if (b.ai[i] !== AI.approach || b.frozen[i] || b.stun[i] || b.down[i] || len(b.x[i] - c.x[i], b.y[i] - c.y[i]) > CHASE.gets) { c.x[i] = b.x[i]; c.y[i] = b.y[i]; c.held[i] = 0; } else c.held[i]++;
      if (d < CHASE.loses && s >= CHASE.low && c.held[i] < T(CHASE.held)) continue;
      c.does[i] = DOES.gaveUp;
    } else if (s >= CHASE.low + (c.does[i] === DOES.gaveUp ? CHASE.back : 2) && (meets(w, i) || (d < CHASE.stirs && hurt & lot) || (d < CHASE.loses && hit(i)) || (d < Infinity && s >= total - 3))) {
      c.does[i] = DOES.hunts; b.speedMult[i] = 1; c.x[i] = b.x[i]; c.y[i] = b.y[i]; c.held[i] = 0;
      continue;
    }
    if (!onScreen(w, b.x[i], b.y[i]) && (c.does[i] === DOES.gaveUp || s > last + 10)) { b.kind[i] = KIND.none; continue; }
    if (c.does[i] === DOES.fresh) b.chill[i] = Math.max(b.chill[i], CHASE.chill);
    let pace: number = lot === 2 && s < CHASE.top ? CHASE.climbs : CHASE.pace;
    if (lot === 1 && h.slot[SISTER] >= 0) {
      // in their places behind the sister, whatever she runs at: never up to her
      const off = h.s[SISTER] - CHASE.behind - (c.tag[i] - 1) * CHASE.gap - s, prey = h.slot[SISTER], run = len(b.vx[prey], b.vy[prey]);
      pace = Math.max(0.5, run + Math.max(-CHASE.spurt, Math.min(CHASE.spurt, off * CHASE.gains)));
    }
    b.speedMult[i] = pace / (ARCHETYPES[b.arch[i]].speed * (1 - chillSlowOf(b.chill[i])));
  }
}

/** Where body i runs to while it is after the people; undefined: it hunts, or is none of these. */
function runsTo(w: World, i: number): [number, number] | undefined {
  if (!chases(w, i)) return undefined;
  const tag = w.chase!.tag[i], s = routeAt(harborWay, w.bodies.x[i], w.bodies.y[i]);
  return beside(s + 3, tag > STAIR ? CHASE.stairSides[(tag - STAIR - 1) % CHASE.stairSides.length] : CHASE.sides[(tag - 1) % CHASE.sides.length]);
}

/** A world whose harbor people are chased (over withHarborFolk). */
export function withCourtChase(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.harbor) w.chase = newCourtChase(); },
    director: (w) => { m.director(w); if (w.chase) tickCourtChase(w); },
    enemies: {
      ...m.enemies,
      restAt: (w, i) => (w.chase ? runsTo(w, i) : undefined) ?? m.enemies?.restAt?.(w, i),
      // (never for the people, who get away)
      target: (w, i) => (w.chase?.tag[i] && w.harbor!.slot.some((p) => p >= 0) ? nearest(w, i)[0] : m.enemies?.target?.(w, i) ?? -1),
    },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.chase ? [w.chase] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.chase) w.chase.tag[i] = w.chase.does[i] = w.chase.x[i] = w.chase.y[i] = w.chase.held[i] = 0; },
  };
}
