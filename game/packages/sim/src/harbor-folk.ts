/**
 * The harbor's people on the way there (docs/campaign/canon.md), once the main gate stands open on the snow. They run in from
 * the quay, the other way along your road, frost on their coats: two together, then one with another over his shoulder and
 * somebody behind them. On the stair a dock worker comes up, stops by you, says what has happened, and runs on; once the
 * quay is won they come back (dock-worker.ts).
 *
 * Each comes into the world off everybody's screen, ahead of the foremost wizard, and leaves it once they are past and nobody
 * sees them. They are ally bodies in nobody's way: they run through a wizard, and he through them (Mode.passes). They are hurt and
 * chilled like any body, so Life heals them and Fire thaws them, and either way they run the better for it; nothing
 * takes their last health. All of it lives in w.harbor. why: code/2026-12-23-the-gate-shuts
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { chaseAt, chaseNear, chaseOver } from './court-chase';
import { turnToward } from './enemies';
import { len } from './geom';
import { routeAt, routePoint, type LeadRoute } from './guide';
import { harborPhase } from './harbor';
import { ICE_PHASE, IS } from './ice';
import { MAIN_PHASE, mainPhase } from './main-gate';
import type { Mode } from './mode';
import { PATIENT, onScreen } from './patients';
import { spawnAlly } from './spawn';
import { framed, lineDone, lineOver, say } from './talk';
import { atan2Turns } from './trig';
import { workAdd } from './work';
import { KIND, MAX_SEATS, type HarborFolk, type World } from './world';

/** Their way, from the quay up the stair, in by the west gate, across the courtyard and out by the main one (world): 1.5 u clear of anything either side, but for the fishers' things at its first corner. */
export const HARBOR_WAY: readonly (readonly [number, number])[] = [
  [-211, 112], [-211, 64], [-211, 38], [-207, 25], [-198, 18.5], [-116, 18.5], [-108, 20], [-97, 27.6], [-81, 33.2], [-55, 33.2], [-43, 32], [-38, 28], [-33.4, 24], [-31, 18.8], [-25, 17.8],
  [-20, 19], [43, 20], [54, 18.5], [70, 17.5], [86, 10.5], [104, 5], [140, 5],
];
/** The same, measured: s is u from the quay. */
export const harborWay: LeadRoute = { x: [], y: [], s: [] };
HARBOR_WAY.forEach(([x, y], k) => { harborWay.s.push(k ? harborWay.s[k - 1] + len(x - harborWay.x[k - 1], y - harborWay.y[k - 1]) : 0); harborWay.x.push(x); harborWay.y.push(y); });

export interface HarborPerson {
  readonly id: string;
  /** The live model they are drawn with (client view3d/harbor-folk.ts). */
  readonly model: string;
  /** Which group they run with; u behind its first, and u to the right of the way. */
  readonly group: number; readonly back: number; readonly side: number;
  /** Over whose shoulder they are (a place in the list). */
  readonly on?: number;
}
export const HARBOR_FOLK: readonly HarborPerson[] = [
  { id: 'net', model: 'wounded2~dock-net', group: 0, back: 0, side: -1.6 },
  { id: 'cook', model: 'wounded~dock-cook', group: 0, back: 1.9, side: -0.1 },
  { id: 'porter', model: 'wounded~dock-porter', group: 1, back: 0, side: -1.7 },
  { id: 'carried', model: 'young-soldier~dock-boy', group: 1, back: 0, side: -1.7, on: 2 },
  { id: 'sister', model: 'wounded2~dock-sister', group: 1, back: 2, side: -0.3 },
  { id: 'dock', model: 'young-soldier~dock-worker', group: 2, back: 0, side: 1.6 },
];
/** The dock worker on the stair. */
export const DOCK = 5;
/** The last of those in the courtyard, whom the goblins are after (court-chase.ts). */
export const SISTER = 4;

export const HARBOR = {
  /** Each group sets off once a wizard has come this far west (x): as the gate opens, in the forecourt; and this far down the stair (y). */
  west: [60, -48], stair: 68,
  /** u ahead of the foremost wizard that they come into the world, at least; and further, till nobody sees it. */
  ahead: 36, step: 4,
  /** u down the stair within which a wizard may see him. */
  sees: 12,
  /** Their share of health, and of a guide's pace; how chilled they are till a Fire thaws them (a trace: their frost is on their coats, not the mist of a Cold hit); health at which they are well. */
  hurt: 0.55, pace: 0.85, chill: 0.03, well: 0.8,
  /** u from a wizard that the dock worker stops, how near he speaks, and s after his words that he runs on. */
  stops: 3.6, speaks: 7.5, after: 0.3,
  /** The most a hit pushes one (u/s). */
  nudge: 3,
  /** s without getting on before they are taken a little up the way. */
  stuck: 2,
} as const;

/** How far one of them has got; `back`: the dock worker's second part. */
export const HP = { wait: 0, run: 1, stop: 2, gone: 3, back: 4 } as const;
const N = HARBOR_FOLK.length;
export const newHarborFolk = (): HarborFolk => ({ phase: new Uint8Array(N), slot: new Int16Array(N).fill(-1), s: new Float64Array(N), warm: new Uint8Array(N), stuck: new Int32Array(N), dock: new Int32Array(3) });

/** Which of them body i is, or -1. */
export const harborPerson = (w: World, i: number): number => (w.harbor && i >= MAX_SEATS && w.bodies.kind[i] === KIND.ally ? w.harbor.slot.indexOf(i) : -1);
/** Person k's body, or -1. */
export const harborBody = (w: World, k: number): number => w.harbor?.slot[k] ?? -1;
/** Do they still have the frost on them? */
export const harborFrost = (w: World, k: number): boolean => w.harbor!.warm[k] === 0;
/** Does the dock worker stand and speak? */
export const dockStops = (w: World): boolean => w.harbor?.phase[DOCK] === HP.stop;

const here = (w: World, s: number): boolean => w.seats.active[s] !== 0 && w.bodies.kind[s] === KIND.wizard;
/** The wizard furthest along towards the harbor, as u along their way; Infinity: nobody. */
function foremost(w: World): number {
  let s = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) if (here(w, i)) s = Math.min(s, routeAt(harborWay, w.bodies.x[i], w.bodies.y[i]));
  return s;
}
/** The wizard furthest behind, the same way: they run on till they are past that one too. */
export function hindmost(w: World): number {
  let s = 0;
  for (let i = 0; i < MAX_SEATS; i++) if (here(w, i)) s = Math.max(s, routeAt(harborWay, w.bodies.x[i], w.bodies.y[i]));
  return s;
}
/** Is the stair's foot, where he comes in, on anybody's screen? (From above the picture reaches 8 u down it: closer than onScreen allows, or a party that has run past the goblins would miss him.) */
const footSeen = (w: World): boolean => { const [x, y] = routePoint(harborWay, 0); for (let s = 0; s < MAX_SEATS; s++) if (here(w, s) && Math.abs(w.bodies.x[s] - x) < PATIENT.offX && y - w.bodies.y[s] < HARBOR.sees && w.bodies.y[s] - y < PATIENT.offY) return true; return false; };
/** Has the fight on the quay begun, or is it over? */
const quayOn = (w: World): boolean => !!w.ice && (w.ice.state[IS.woke] > 0 || harborPhase(w) > ICE_PHASE.quay);
function due(w: World, group: number): boolean {
  const b = w.bodies;
  // the dock worker comes up once no goblin follows anybody down the stair, out of nobody's sight, and never into the fight on the quay
  if (group === HARBOR.west.length && (chaseNear(w) || quayOn(w) || footSeen(w))) return false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!here(w, i)) continue;
    if (group < HARBOR.west.length ? b.x[i] < HARBOR.west[group] && b.y[i] > -13 && b.y[i] < 45 : b.x[i] < -205 && b.x[i] > -217 && b.y[i] > HARBOR.stair) return true;
  }
  return false;
}
/** The point `s` u along, `side` u to the right of the way there. */
export function beside(s: number, side: number): [number, number] {
  const [x, y] = routePoint(harborWay, s), [x1, y1] = routePoint(harborWay, s + 0.5), [x0, y0] = routePoint(harborWay, s - 0.5), dx = x1 - x0, dy = y1 - y0, d = len(dx, dy) || 1;
  return [x - (dy / d) * side, y + (dx / d) * side];
}

function setOff(w: World, group: number, front: number): void {
  const h = w.harbor!;
  let s = Math.max(0, front - HARBOR.ahead);
  for (; s > 0 && onScreen(w, ...routePoint(harborWay, s)); s = Math.max(0, s - HARBOR.step));
  HARBOR_FOLK.forEach((p, k) => {
    if (p.group !== group) return;
    const at = Math.max(0, s - p.back), i = spawnAlly(w, ARCH.guide, ...beside(at, p.side), {});
    h.phase[k] = i < 0 ? HP.gone : HP.run;
    if (i < 0) return;
    h.slot[k] = i; h.s[k] = at;
    w.bodies.hp[i] = w.bodies.maxHp[i] * HARBOR.hurt; w.bodies.chill[i] = HARBOR.chill; w.bodies.speedMult[i] = HARBOR.pace;
  });
}
const leave = (w: World, k: number): void => { const h = w.harbor!; if (h.slot[k] >= 0) w.bodies.kind[h.slot[k]] = KIND.none; h.slot[k] = -1; h.phase[k] = HP.gone; };

/** They have all run past, for a start at the quay. */
export function harborFolkGone(w: World): void { if (w.harbor) { for (let k = 0; k < N; k++) leave(w, k); w.harbor.dock.fill(0); chaseOver(w); } }

/** Wizard nearest body i, and how far. */
function nearestWizard(w: World, i: number): [number, number] {
  let d = Infinity, who = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (here(w, s)) { const l = len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i]); if (l < d) { d = l; who = s; } }
  return [who, d];
}

export function tickHarborFolk(w: World): void {
  const h = w.harbor!, b = w.bodies;
  if (mainPhase(w) !== MAIN_PHASE.wide || h.phase.every((p) => p === HP.gone)) return;
  workAdd('harbor folk', N);
  const front = foremost(w), last = hindmost(w), total = harborWay.s[harborWay.s.length - 1];
  if (front === Infinity) return;
  for (let g = 0; g <= HARBOR.west.length; g++) if (HARBOR_FOLK.every((p, k) => p.group !== g || h.phase[k] === HP.wait) && due(w, g)) setOff(w, g, front);
  for (let k = 0; k < N; k++) {
    const i = h.slot[k], p = HARBOR_FOLK[k];
    if (i < 0 || h.phase[k] === HP.back) continue;
    if (b.kind[i] !== KIND.ally) { h.slot[k] = -1; h.phase[k] = HP.gone; continue; }
    const push = len(b.kx[i], b.ky[i]);
    if (push > HARBOR.nudge) { b.kx[i] *= HARBOR.nudge / push; b.ky[i] *= HARBOR.nudge / push; }
    // the frost stays on till a Fire has thawed it, or a wizard's Life has them well
    if (b.burn[i] > 0 || b.chill[i] <= 0 || b.hp[i] >= HARBOR.well * b.maxHp[i]) h.warm[k] = 1;
    if (!h.warm[k]) b.chill[i] = Math.max(b.chill[i], HARBOR.chill);
    if (p.on !== undefined) { if (h.slot[p.on] < 0) leave(w, k); continue; }
    const was = h.s[k];
    h.s[k] = routeAt(harborWay, b.x[i], b.y[i], Math.max(0, was - 3), was + 3);
    if (h.s[k] >= total - 3 || (h.s[k] > last + 10 && !onScreen(w, b.x[i], b.y[i]))) { leave(w, k); continue; }
    if (k === DOCK) {
      const [who, d] = nearestWizard(w, i);
      if (h.phase[k] === HP.run && d < HARBOR.stops && !chaseNear(w) && !lineDone(w, 'seaFrozen')) h.phase[k] = HP.stop;
      if (who >= 0 && d < HARBOR.speaks && !chaseNear(w) && framed(w, who, [b.x[i], b.y[i]])) say(w, 'seaFrozen', 4);
      if (h.phase[k] === HP.stop) {
        if (who >= 0) turnToward(w, i, atan2Turns(b.y[who] - b.y[i], b.x[who] - b.x[i]));
        if (lineOver(w, 'seaFrozen', HARBOR.after)) h.phase[k] = HP.run;
        continue;
      }
    }
    if (Math.abs(h.s[k] - was) < 0.01 && !waits(w, k) && !b.frozen[i] && !b.stun[i]) { if (++h.stuck[k] > T(HARBOR.stuck)) { h.stuck[k] = 0; [b.x[i], b.y[i]] = beside(h.s[k] + 1.5, p.side); } } else h.stuck[k] = 0;
  }
}

/** Last in the tick: whoever is carried is where their carrier is. */
function carry(w: World): void {
  const h = w.harbor!, b = w.bodies;
  HARBOR_FOLK.forEach((p, k) => {
    const i = h.slot[k], by = p.on === undefined ? -1 : h.slot[p.on];
    if (i < 0 || by < 0) return;
    b.x[i] = b.x[by]; b.y[i] = b.y[by]; b.face[i] = b.face[by]; b.kx[i] = b.ky[i] = 0;
  });
}

/** Does the dock worker wait below a fight on his way up? */
const waits = (w: World, k: number): boolean => k === DOCK && w.harbor!.slot[k] >= 0 && chaseAt(w, w.bodies.x[w.harbor!.slot[k]], w.bodies.y[w.harbor!.slot[k]]);

/** Where person i walks to now (EnemyRules.allyPost), or undefined: they are none of these. */
function harborPost(w: World, i: number): [number, number] | undefined {
  const k = harborPerson(w, i);
  if (k < 0) return undefined;
  const h = w.harbor!, on = HARBOR_FOLK[k].on;
  if (on !== undefined || h.phase[k] === HP.stop || waits(w, k)) return [w.bodies.x[i], w.bodies.y[i]];
  return beside(h.s[k] + 2, HARBOR_FOLK[k].side);
}

/** A world the harbor's people run into. */
export function withHarborFolk(m: Mode): Mode {
  const mine = (w: World, i: number): boolean => harborPerson(w, i) >= 0;
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.mainGate) w.harbor = newHarborFolk(); },
    director: (w) => { m.director(w); if (w.harbor) tickHarborFolk(w); },
    late: (w) => { m.late?.(w); if (w.harbor) carry(w); },
    struck: (w, src, t, o) => (mine(w, t) && !o.p ? 'nudge' : m.struck?.(w, src, t, o)),
    spares: (w, i) => mine(w, i) || (m.spares?.(w, i) ?? false),
    passes: (w, i) => mine(w, i) || (m.passes?.(w, i) ?? false),
    enemies: { ...m.enemies, allyPost: (w, i) => (w.harbor ? harborPost(w, i) : undefined) ?? m.enemies?.allyPost?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.harbor ? [w.harbor] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); const k = w.harbor ? w.harbor.slot.indexOf(i) : -1; if (k >= 0) { w.harbor!.slot[k] = -1; w.harbor!.phase[k] = HP.gone; } },
  };
}
