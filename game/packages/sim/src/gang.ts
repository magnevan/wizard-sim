/**
 * The highwaymen: a gang who fights by a plan (rated fights with one of them, challenge.ts). How a plan is called, heard and broken is plans.ts;
 * here is which ones they have (PLANS), and what each of them does in one and without one.
 *
 *   ROPE     the crossbows and the fencers come from one side, and drive you to where two ropers lie in wait with their rope on the other
 *   DOOR     the woman with the coach's door walks at you, the crossbows behind it, and once she is near they step out and shoot together
 *   AIM      the crossbows hold their shots until all of them are ready, and shoot at once. Only the captain calls it, or it comes of DOOR
 *   WHISTLE  they all come at once for a few seconds, and the crossbows shoot without a wait. Only the captain has a whistle
 *   RUSH     you are floored or held: whoever is near goes for you, at once
 *   PIN      you stand with rock behind you: they shut the open side, the rope across it, and come in
 *   COVER    you are hurting them badly: out of your sight behind what there is, or apart from each other, and the crossbows come out again first
 *   GUARD    you are at the captain: he gets away from you, her door and the fencers come between
 *   BACK     half of them are down: they draw off together, and leave the rope behind them for who comes after
 *   ESCAPE   the captain is badly hurt and runs for it, and the others hold you up. If he gets away it is over too
 *
 * A plan is picked for the ground and for what you are doing (gang-ground.ts, the plans' `worth`), and turned when you do something else.
 *
 *   CROSSBOWS  stand all round you, as far from each other as they can be, so no one wall stops them all.
 *   ROPERS     work in twos. At a walk you stumble on their rope, at a run you fall. Hurt, stun or floor either and it drops. Blink goes past it.
 *   DOOR       it is cover she carries, sets down before a crossbowman and leaves there when you come for her. What is thrown at it breaks it,
 *              Fire sooner.
 *   FENCER     steps aside from a shot or a beam that comes straight at him, and lunges. After one step or one lunge he is open for a while.
 *   CAPTAIN    calls the plans. When he falls the others lose heart and run, as do the last few of a gang without one.
 *
 * A drawing of it (view3d/gang.ts) reads GANG's times and gangNow. why: design/2027-01-02-highwaymen-who-fight-by-a-plan
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { bulldozes } from './auras';
import { canAct } from './cast';
import { WALL } from './compile';
import { BODY, T } from './config';
import { EL, N_EL } from './elements';
import { angleDiff, len } from './geom';
import { ringSpot, runOf } from './hunt';
import { canStand, clearWay } from './nav';
import { GOES, NOW, SAID, actsOn, newCrew, shouts, tickPlans, type Band, type Crew, type Plan } from './plans';
import { coverFrom, cornered, ropeSite, type Site } from './gang-ground';
import { STEP, foresee, goX, goY, walks } from './roles';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MAX_WALLS, MISSILE, PHASE, TEAM, hopSafe, type World } from './world';
import { isCoachDoor, segLen } from './walls';
import { workAdd } from './work';

export const GANG = {
  rope: {
    /** Half of the way between the two at their places, u; the shortest and the longest rope, and s it takes to pull taut. */
    half: 3.3, least: 2.4, most: 8.6, pulls: 0.4,
    /** They pull when you would come over the line between them within so many s, and let it lie when you would not for so many. */
    soon: 1.3, waits: 0.9,
    /** Crossed faster than this, u/s, it floors you for `floors` s; slower and it holds your foot for `holds` s. What either hurts. */
    fast: 7.6, floors: 0.7, holds: 0.3, hurts: 5,
    /** s before the two try again: after it caught somebody, and after one of them was hit. */
    again: 5, hit: 1.6,
    /** They line up this far before you, u, pull it taut and run it through you at this pace, u/s, until this far behind you; and so much to the side, u/s, to keep you between them. */
    before: 4.6, sweeps: 6.3, past: 3, slides: 2.2,
    /** From no nearer and no further off than this, u, do they run it. */
    from: 2.2, runs: 6.5,
    /** How far off they wait until somebody calls for the rope, and how far off the wizard has to get for them to give it up, u. */
    lurks: 8, gives: 24,
  },
  door: {
    /** Its strength, half its width, and how far before her it is, u; how fast she turns with it, turns/s. */
    hp: 70, half: 0.9, ahead: 0.95, turns: 0.3, fire: 2,
    /** s to set it down and to pick it up. She sets it `covers` u before whom it is for, with a wizard between these two distances, and leaves it for a wizard nearer than `fists` u. */
    sets: 0.45, lifts: 0.5, covers: 2.3, near: 4, far: 14, fists: 4.5,
    /** s it may stand where it is of no use before she goes back for it. */
    idle: 2.2,
  },
  step: {
    /** A shot that will be on him within so many s, and a beam's line this near his edge, u, make him step; s he braces first, then how long and how fast he goes. */
    sees: 0.42, beam: 0.25, tell: 0.09, goes: 0.2, pace: 12.5,
    /** s before he can again. */
    rest: 3,
  },
  /** The plans: s the caller points and the captain whistles; × their pace while they all come, or rush one who is down; s from one plan to the next with a captain and without, and before the first of a fight and its first whistle; u his voice carries and another's; no nearer than `fists` u does he go for a wizard himself. */
  plans: { calls: 0.7, whistles: 0.8, pace: 1.3, gap: { led: [1, 2.5], not: [2.5, 4] }, first: { any: 1.4, whistle: 8 }, hears: { led: 22, not: 14 }, fists: 5 },
  /** How wide the crossbows stand when they drive you, turns, how near the door comes, u, and at what pace, u/s. */
  drive: { wide: 0.3, near: 5.5, pace: 3.4 },
  /** They run: × their own run, until so far from every wizard, u, or for so many s; and the share of the most who were up at once at which a gang with no captain gives up. */
  flee: { pace: 1.1, gone: 24, secs: 8, few: 0.3 },
  /** ROPE: how near to their places the ropers have to be, u, and s at most until the others come; till then these stand so far off, u. */
  ready: { near: 1.2, secs: 3.2, off: 7, /** How good a place has to be (gang-ground.ts) for the rope to lie there and wait for somebody who walks; in a gap from rock to rock. */ worth: 1.6, gap: 1.1 },
  /** PIN: how much round you has to be shut by rock, 0 to 1, and how much less lets you out again; how near the door and the fencers stand at first, u, and s until the fencers go in. */
  pin: { shut: 0.38, out: 0.22, near: 5, waits: 1.5 },
  /** COVER: the share of all their health that they lost in the last seconds, and s they stay down, the crossbows and the others. */
  cover: { harm: 0.2, bows: 1.3, secs: 2.8 },
  /** GUARD: how near you have to be to the captain, u. ESCAPE: what share of his health he has left, how far from every wizard he has to get, u, after s at the least, and × his run. */
  guard: { near: 6 }, escape: { left: 0.35, gone: 20, secs: 4, pace: 1.2 },
  /** BACK: the share of the most who were up at once, how few are too few for it, and how far off they gather, u. */
  back: { left: 0.5, least: 3, far: 15 },
  /** s they look about them when a plan has failed. */
  looks: 0.6,
  /** How far off the crossbows stand, u. */
  ring: 8.5,
} as const;

/** What a body is doing. `calls`: points and shouts a plan; `looks`: at a loss, since one failed; `ropes`: pulling it taut, and holding it; `sets`, `down` and `lifts`: her door is going down, stands by itself, comes up again. */
export const GANGS = { no: 0, pulls: 1, taut: 2, sets: 3, down: 4, lifts: 5, braces: 6, steps: 7, whistles: 8, flees: 9, calls: 10, looks: 11 } as const;
/** Their plans, by number (plans.ts). */
export const PLAN = { none: 0, rope: 1, door: 2, aim: 3, whistle: 4, rush: 5, pin: 6, cover: 7, guard: 8, back: 9, escape: 10 } as const;

/** Per body. `does`: GANGS; `t`: ticks of it; `with`: a roper's other; `rest`: ticks until it may again; `x`, `y`: the way of a step or a sweep; `lx`, `ly`: where it stood last tick. `st`: see ST. */
export interface Gang extends Crew { does: Uint8Array; t: Int32Array; with: Int16Array; rest: Int32Array; x: Float64Array; y: Float64Array; lx: Float64Array; ly: Float64Array; /** Where a roper goes. */ toX: Float64Array; toY: Float64Array; st: Int32Array; /** Ticks since a rope caught each seat. */ caught: Int32Array; heard: Int32Array; again: Int32Array; now: Int32Array;
  /** Where the plan that is on takes them: see LAND. */ land: Float64Array; /** Where each goes for cover, its health last tick, and how much of all of it they lost of late. */ hideX: Float64Array; hideY: Float64Array; was: Float64Array; harm: Float64Array }
/** `rope`, 0: across wherever the wizard goes, else its place is x, y, from a to b, and `pair` has it; the open way out of a corner (shut, ux, uy); where they gather (rx, ry). */
export const LAND = { rope: 0, x: 1, y: 2, ax: 3, ay: 4, bx: 5, by: 6, pair: 7, shut: 8, ux: 9, uy: 10, rx: 11, ry: 12 } as const;
/** `beat`: their captain has fallen; `led`: a captain has been seen; `most`: the most who were up at one time; `all`: nobody else will; `turned`: this plan has gone another way once; `chain`: how many plans came one of the other; `backs`, `saved`: they have drawn off, and he has tried to get away; `go`: the rope lies ready, and the others drive you to it. */
const ST = { beat: 0, led: 1, most: 2, all: 3, turned: 4, chain: 5, backs: 6, saved: 7, go: 8 } as const;
export const newGang = (): Gang => ({
  does: new Uint8Array(MAX_BODIES), t: new Int32Array(MAX_BODIES), with: new Int16Array(MAX_BODIES).fill(-1), rest: new Int32Array(MAX_BODIES),
  x: new Float64Array(MAX_BODIES), y: new Float64Array(MAX_BODIES), lx: new Float64Array(MAX_BODIES), ly: new Float64Array(MAX_BODIES), toX: new Float64Array(MAX_BODIES), toY: new Float64Array(MAX_BODIES), st: new Int32Array(9), land: new Float64Array(13), hideX: new Float64Array(MAX_BODIES), hideY: new Float64Array(MAX_BODIES), was: new Float64Array(MAX_BODIES), harm: new Float64Array(1), caught: new Int32Array(MAX_SEATS).fill(1e6), ...newCrew(11, GANG.plans.first.any),
  again: Int32Array.from([0, 0, 0, 0, T(GANG.plans.first.whistle), 0, 0, 0, 0, 0, 0]), // (by PLAN)
});

export const ofGang = (arch: number): boolean => arch >= ARCH.crossbow && arch <= ARCH.captain;
const lives = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const isA = (w: World, i: number, arch: number): boolean => lives(w, i) && w.bodies.arch[i] === arch;
const able = (w: World, i: number): boolean => canAct(w, i) && w.bodies.root[i] <= 0;
export const flees = (w: World, i: number): boolean => w.gang?.does[i] === GANGS.flees;
/** Do they all come at once just now? */
export const allComing = (w: World): boolean => !!w.gang && w.gang.now[NOW.told] > 0 && w.gang.now[NOW.plan] === PLAN.whistle;
/** The plan body i acts on, or PLAN.none. */
export const planOf = (w: World, i: number): number => (w.gang ? actsOn(w.gang, i) : 0);
/** Does it go for its wizard with all it has just now? */
const goesIn = (w: World, i: number): boolean => { const p = planOf(w, i); return p === PLAN.whistle || p === PLAN.rush || ((p === PLAN.guard || p === PLAN.escape || (p === PLAN.rope && w.gang!.st[ST.go] > 0)) && w.bodies.arch[i] === ARCH.fencer); };
/** Is the plan one in which the ropers i and j have a rope to lay? */
const atRope = (w: World, i: number, j: number): boolean => { const p = planOf(w, i), L = w.gang!.land; return p === planOf(w, j) && (p === PLAN.rope || ((p === PLAN.pin || p === PLAN.back) && L[LAND.rope] > 0 && L[LAND.pair] === Math.min(i, j))); };
/** Has the rope of i and j a place of its own? */
const sited = (w: World, i: number, j: number): boolean => w.gang!.land[LAND.rope] > 0 && w.gang!.land[LAND.pair] === Math.min(i, j);

/** Slot i is somebody else's now (Mode.onSpawn). */
export function forgetGang(w: World, i: number): void {
  const g = w.gang;
  if (!g) return;
  if (g.with[i] >= 0 && g.with[g.with[i]] === i) letLie(w, g.with[i], 0);
  g.does[i] = GANGS.no; g.t[i] = 0; g.with[i] = -1; g.x[i] = g.y[i] = 0; g.toX[i] = w.bodies.x[i]; g.toY[i] = w.bodies.y[i];
  g.lx[i] = w.bodies.x[i]; g.ly[i] = w.bodies.y[i]; g.rest[i] = 0; g.heard[i] = -1; g.was[i] = w.bodies.hp[i];
}

/** What body i is at, for the drawing, and for how long (s). */
export function gangNow(w: World, i: number, alpha = 0): { does: number; s: number; with: number; x: number; y: number } | null {
  const g = w.gang;
  return g?.does[i] ? { does: g.does[i], s: (g.t[i] + alpha) / T(1), with: g.with[i], x: g.x[i], y: g.y[i] } : null;
}
/** The door that body i has, or -1. */
export function doorOf(w: World, i: number): number {
  for (let k = 0; k < MAX_WALLS; k++) if (w.walls.owner[k] === i && isCoachDoor(w, k)) return k;
  return -1;
}

function nearestWizard(w: World, x: number, y: number): [seat: number, d: number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const d = len(b.x[s] - x, b.y[s] - y);
    if (d < bd) { bd = d; best = s; }
  }
  return [best, bd];
}
/** Whom body i is after: the one their plan is for, else the nearest. */
function quarry(w: World, i: number, x = w.bodies.x[i], y = w.bodies.y[i]): [seat: number, d: number] {
  const t = gangTarget(w, i);
  return t >= 0 ? [t, len(w.bodies.x[t] - x, w.bodies.y[t] - y)] : nearestWizard(w, x, y);
}
/** The wizard body i's plan is for, or -1. */
export const gangTarget = (w: World, i: number): number => (planOf(w, i) ? w.gang!.now[NOW.seat] : -1);
const note = (w: World, ev: number, who: number, amount = 0, src = -1): void => { w.events.push({ tick: w.clock[0], kind: 'note', ev, who, src, x: w.bodies.x[who], y: w.bodies.y[who], amount }); };
const does = (w: World, i: number, what: number): void => { const g = w.gang!; g.does[i] = what; g.t[i] = 0; };

// ---- Losing heart ----

/** Everybody of the gang drops what they are at and runs. */
function loseHeart(w: World): void {
  let any = -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!lives(w, i) || !ofGang(w.bodies.arch[i]) || flees(w, i)) continue;
    const k = doorOf(w, i);
    if (k >= 0) dropDoor(w, k);
    w.gang!.with[i] = -1; does(w, i, GANGS.flees); w.bodies.ai[i] = AI.approach; w.bodies.aiT[i] = 0;
    any = i;
  }
  if (any >= 0) note(w, EV.loseHeart, any);
}

/** Has the fight gone against them? `all`: nobody else will come. */
export function tellGang(w: World, all: boolean): void { if (w.gang) w.gang.st[ST.all] = all ? 1 : 0; }

/** Their captain has fallen: those who were still on their way stay away. */
export const gangBeaten = (w: World): boolean => !!w.gang?.st[ST.beat];

function heart(w: World): void {
  const g = w.gang!, b = w.bodies;
  let led = false, up = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!lives(w, i) || !ofGang(b.arch[i]) || flees(w, i)) continue;
    up++;
    if (b.arch[i] === ARCH.captain) led = true;
  }
  g.st[ST.most] = Math.max(g.st[ST.most], up);
  const fell = g.st[ST.led] && !led;
  g.st[ST.led] = led ? 1 : 0;
  if (fell) g.st[ST.beat] = 1;
  if (up && (fell || (!led && g.st[ST.all] && up <= Math.floor(g.st[ST.most] * GANG.flee.few)))) loseHeart(w);
}

// ---- The ropers ----

/** Neither roper i nor its other holds a rope any more, and they don't try again for `rest` s. */
function letLie(w: World, i: number, rest: number): void {
  const g = w.gang!, j = g.with[i];
  for (const q of j >= 0 ? [i, j] : [i]) if (g.does[q] === GANGS.pulls || g.does[q] === GANGS.taut) { does(w, q, GANGS.no); g.x[q] = g.y[q] = 0; g.rest[q] = Math.max(g.rest[q], T(rest)); }
}

/** Each roper without another takes the nearest who has none. */
function pairUp(w: World): void {
  const g = w.gang!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (g.with[i] < 0) continue;
    const j = g.with[i];
    if (isA(w, i, ARCH.roper) && !flees(w, i) && isA(w, j, ARCH.roper) && !flees(w, j) && g.with[j] === i) continue;
    letLie(w, i, GANG.rope.hit); g.with[i] = -1;
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!isA(w, i, ARCH.roper) || g.with[i] >= 0 || flees(w, i)) continue;
    let best = -1, bd = 40;
    for (let j = i + 1; j < MAX_BODIES; j++) {
      if (!isA(w, j, ARCH.roper) || g.with[j] >= 0 || flees(w, j)) continue;
      const d = len(b.x[j] - b.x[i], b.y[j] - b.y[i]);
      if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { g.with[i] = best; g.with[best] = i; g.rest[i] = g.rest[best] = Math.max(g.rest[i], g.rest[best]); }
  }
}

const pack: number[] = [];
/** The side of the line from a to b that p is on, u. */
const sideOf = (ax: number, ay: number, bx: number, by: number, px: number, py: number): number => { const l = len(bx - ax, by - ay) || 1; return ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / l; };
/** Does the way from (x0, y0) to (x1, y1) lead over the rope between a and b? */
function crosses(ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const p = sideOf(ax, ay, bx, by, x0, y0), q = sideOf(ax, ay, bx, by, x1, y1);
  if (p * q >= 0 && p !== 0) return false;
  const k = p === q ? 0 : p / (p - q), x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, l2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) || 1, u = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2;
  return u > 0.02 && u < 0.98;
}

/** The places for ropers i and j at wizard t: across their way as soon as the two can be there. */
function places(w: World, i: number, j: number, t: number): void {
  const { toX: ropeX, toY: ropeY } = w.gang!, b = w.bodies, R = GANG.rope, run = Math.max(1, runOf(w, i)), x = b.x[t], y = b.y[t], mx = (b.x[i] + b.x[j]) / 2, my = (b.y[i] + b.y[j]) / 2;
  const put = (cx: number, cy: number, ux: number, uy: number): number => { // (either of them on the side it has the shorter way to)
    const ax = cx - uy * R.half, ay = cy + ux * R.half, bx = cx + uy * R.half, by = cy - ux * R.half;
    const one = Math.max(len(ax - b.x[i], ay - b.y[i]), len(bx - b.x[j], by - b.y[j])), two = Math.max(len(bx - b.x[i], by - b.y[i]), len(ax - b.x[j], ay - b.y[j]));
    if (one <= two) { ropeX[i] = ax; ropeY[i] = ay; ropeX[j] = bx; ropeY[j] = by; } else { ropeX[i] = bx; ropeY[i] = by; ropeX[j] = ax; ropeY[j] = ay; }
    return Math.min(one, two);
  };
  if (sited(w, i, j)) { // (it waits at its place, the ends where each has the shorter way)
    const L = w.gang!.land, ax = L[LAND.ax], ay = L[LAND.ay], bx = L[LAND.bx], by = L[LAND.by], straight = len(ax - b.x[i], ay - b.y[i]) + len(bx - b.x[j], by - b.y[j]) <= len(bx - b.x[i], by - b.y[i]) + len(ax - b.x[j], ay - b.y[j]);
    ropeX[i] = straight ? ax : bx; ropeY[i] = straight ? ay : by; ropeX[j] = straight ? bx : ax; ropeY[j] = straight ? by : ay;
    return;
  }
  // before you, on the side they are on, or across your way where they can be there first
  const d = len(x - mx, y - my), ux = d > 0.5 ? (x - mx) / d : 1, uy = d > 0.5 ? (y - my) / d : 0, sx = x + b.vx[t] * 0.4, sy = y + b.vy[t] * 0.4;
  const n = walks(w, t) ? foresee(w, t, pack) : 0;
  let px = 0, py = 0;
  workAdd('gang ropes', n);
  for (let k = 1; k <= n; k++) {
    const hx = goX[k] - px, hy = goY[k] - py, h = len(hx, hy) || 1;
    px = goX[k]; py = goY[k];
    const cx = x + px, cy = y + py, far = put(cx, cy, hx / h, hy / h);
    if (k > 2 && far <= run * BODY.pace * (k * STEP - R.pulls) && clearWay(w, ropeX[i], ropeY[i], ropeX[j], ropeY[j])) return;
  }
  put(sx - ux * R.before, sy - uy * R.before, ux, uy);
}

/** Without a plan for it the two keep apart on the side they are on, and wait for one. */
function lurk(w: World, i: number, j: number, t: number): void {
  const { toX: ropeX, toY: ropeY } = w.gang!, b = w.bodies, R = GANG.rope, x = b.x[t], y = b.y[t], mx = (b.x[i] + b.x[j]) / 2 - x, my = (b.y[i] + b.y[j]) / 2 - y, d = len(mx, my) || 1, ux = mx / d, uy = my / d, cx = x + ux * R.lurks, cy = y + uy * R.lurks;
  const k = (b.x[i] - b.x[j]) * -uy + (b.y[i] - b.y[j]) * ux >= 0 ? R.half : -R.half;
  ropeX[i] = cx - uy * k; ropeY[i] = cy + ux * k; ropeX[j] = cx + uy * k; ropeY[j] = cy - ux * k;
}

/** Would wizard t come over the line between i and j within `s` s, going on as they do? */
function comesOver(w: World, i: number, j: number, t: number, s: number): boolean {
  const b = w.bodies, n = Math.min(foresee(w, t, pack), Math.ceil(s / STEP));
  let x = b.x[t], y = b.y[t];
  for (let k = 1; k <= n; k++) {
    const nx = b.x[t] + goX[k], ny = b.y[t] + goY[k];
    if (crosses(b.x[i], b.y[i], b.x[j], b.y[j], x, y, nx, ny)) return true;
    x = nx; y = ny;
  }
  return false;
}

/** The rope between i and j meets wizard s. */
function trips(w: World, i: number, j: number, s: number, strike: Strike): void {
  const b = w.bodies, g = w.gang!, R = GANG.rope, wx = (b.x[s] - g.lx[s]) * T(1), wy = (b.y[s] - g.ly[s]) * T(1), mx = ((b.x[i] - g.lx[i] + b.x[j] - g.lx[j]) / 2) * T(1), my = ((b.y[i] - g.ly[i] + b.y[j] - g.ly[j]) / 2) * T(1);
  const l = len(b.x[j] - b.x[i], b.y[j] - b.y[i]) || 1, nx = -(b.y[j] - b.y[i]) / l, ny = (b.x[j] - b.x[i]) / l, v = (wx - mx) * nx + (wy - my) * ny, fast = Math.abs(v) >= R.fast * BODY.pace;
  if (bulldozes(w, s)) { // he takes the rope with him, and them
    for (const q of [i, j]) b.down[q] = Math.max(b.down[q], T(R.floors * 2));
    letLie(w, i, R.again);
    note(w, EV.ropeDrops, i);
    return;
  }
  const way = v < 0 ? -1 : 1, hp = b.hp[s];
  strike(w, i, s, R.hurts, fast ? 5 : 0, nx * way, ny * way);
  if (b.hp[s] < hp) { // (a ward or a guard that stops it stops the fall too)
    b.vx[s] = b.vy[s] = 0;
    if (fast) { b.down[s] = Math.max(b.down[s], T(R.floors)); w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: s, src: i, x: b.x[s], y: b.y[s] }); }
    else b.root[s] = Math.max(b.root[s], T(R.holds));
  }
  g.caught[s] = 0;
  note(w, EV.ropeTrips, s, fast ? 1 : 0, i);
  letLie(w, i, R.again);
}

function ropes(w: World, strike: Strike): void {
  const g = w.gang!, { toX: ropeX, toY: ropeY } = g, b = w.bodies, R = GANG.rope;
  pairUp(w);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    const j = g.with[i];
    if (j < i) continue;
    const held = g.does[i] === GANGS.pulls || g.does[i] === GANGS.taut, hurt = w.clock[0] - Math.max(b.lastHit[i], b.lastHit[j]) <= 1 && w.clock[0] > 1;
    if (g.rest[i] > 0) g.rest[i]--;
    if (g.rest[j] > 0) g.rest[j]--;
    if (held && (hurt || !able(w, i) || !able(w, j))) { letLie(w, i, R.hit); if (atRope(w, i, j)) g.now[NOW.mark]++; note(w, EV.ropeDrops, i); continue; }
    const mx = (b.x[i] + b.x[j]) / 2, my = (b.y[i] + b.y[j]) / 2, [t] = quarry(w, i, mx, my), l = len(b.x[j] - b.x[i], b.y[j] - b.y[i]);
    const on = atRope(w, i, j);
    if (t >= 0 && !on) { if (held) letLie(w, i, 0); lurk(w, i, j, t); continue; }
    if (t < 0) { if (held) letLie(w, i, 0); ropeX[i] = b.x[i]; ropeY[i] = b.y[i]; ropeX[j] = b.x[j]; ropeY[j] = b.y[j]; continue; }
    const fits = l >= R.least && l <= R.most && clearWay(w, b.x[i], b.y[i], b.x[j], b.y[j]);
    if (!held) {
      places(w, i, j, t);
      if (g.rest[i] > 0 || g.rest[j] > 0 || !fits || !able(w, i) || !able(w, j)) continue;
      const moves = walks(w, t), nx = -(b.y[j] - b.y[i]) / l, ny = (b.x[j] - b.x[i]) / l, off = (b.x[t] - mx) * nx + (b.y[t] - my) * ny, to = Math.abs((b.x[t] - mx) * ny - (b.y[t] - my) * nx);
      // (the wizard stands between the two and before them, and nothing is in the way)
      const there = !sited(w, i, j) && l > R.half && Math.abs(off) > R.from && Math.abs(off) < R.runs && to < l / 2 - 0.8 && clearWay(w, mx, my, b.x[t], b.y[t]);
      if (!there && !(moves && comesOver(w, i, j, t, R.soon))) continue;
      does(w, i, GANGS.pulls); does(w, j, GANGS.pulls);
      const way = off < 0 ? -1 : 1;
      g.x[i] = g.x[j] = there ? nx * way : 0; g.y[i] = g.y[j] = there ? ny * way : 0;
      if (planOf(w, i) === PLAN.rope) goes(w, t);
      note(w, EV.ropePulls, i);
      continue;
    }
    g.t[i]++; g.t[j]++;
    if (!fits) { letLie(w, i, 0.5); continue; }
    if (g.does[i] === GANGS.pulls) { if (g.t[i] >= T(R.pulls)) { does(w, i, GANGS.taut); does(w, j, GANGS.taut); g.toX[i] = g.toX[j] = g.toY[i] = g.toY[j] = 0; } continue; } // (from here on it is how fast they go, no longer where to)
    for (let s = 0; s < MAX_SEATS && g.does[i] === GANGS.taut; s++) {
      if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s] || b.down[s] || hopSafe(w, s) || w.mode.unhurt?.(w, s)) continue;
      if (len(b.x[s] - g.lx[s], b.y[s] - g.ly[s]) > 0.6) continue; // (a Blink, not a step)
      // (seen from the rope, which may be moving itself)
      const qx = (b.x[i] - g.lx[i] + b.x[j] - g.lx[j]) / 2, qy = (b.y[i] - g.ly[i] + b.y[j] - g.ly[j]) / 2;
      if (crosses(b.x[i], b.y[i], b.x[j], b.y[j], g.lx[s] + qx, g.ly[s] + qy, b.x[s], b.y[s])) trips(w, i, j, s, strike);
    }
    if (g.does[i] !== GANGS.taut) continue;
    const sweeping = g.x[i] !== 0 || g.y[i] !== 0, along = (b.x[t] - mx) * g.x[i] + (b.y[t] - my) * g.y[i];
    if (sweeping) { // (and a little to the side, to keep them between the two)
      const side = (b.x[t] - mx) * -g.y[i] + (b.y[t] - my) * g.x[i], v = R.sweeps * BODY.pace, k = along > 0 ? Math.max(-1, Math.min(1, side)) * R.slides * BODY.pace : 0;
      for (const q of [i, j]) { b.vx[q] = g.x[i] * v - g.y[i] * k; b.vy[q] = g.y[i] * v + g.x[i] * k; g.toX[q] = b.vx[q]; g.toY[q] = b.vy[q]; }
      if (along < -R.past || g.t[i] > T(2.2 / BODY.pace)) letLie(w, i, 1); continue; }
    if (g.t[i] <= T(R.waits) || (walks(w, t) && comesOver(w, i, j, t, R.waits + 1))) continue;
    // he isn't coming: they run it at him, if he stands before it and not at the end of it
    const rx = b.x[t] - mx, ry = b.y[t] - my, nx = -(b.y[j] - b.y[i]) / l, ny = (b.x[j] - b.x[i]) / l, off = rx * nx + ry * ny;
    if (Math.abs(off) > (sited(w, i, j) ? R.runs / 2 : R.runs) || Math.abs(rx * ny - ry * nx) > l / 2 + 1) { letLie(w, i, 0.3); continue; }
    g.t[i] = g.t[j] = 0; g.x[i] = g.x[j] = off < 0 ? -nx : nx; g.y[i] = g.y[j] = off < 0 ? -ny : ny;
  }
}

// ---- The door ----

function setDoor(w: World, k: number, x: number, y: number, face: number): void {
  const wl = w.walls, dx = cosTurns(face) * GANG.door.half, dy = sinTurns(face) * GANG.door.half;
  wl.x1[k] = x - dy; wl.y1[k] = y + dx; wl.x2[k] = x + dy; wl.y2[k] = y - dx;
}
/** The door goes up before her; false: no wall slot is free for it. */
function takeDoor(w: World, i: number): boolean {
  const wl = w.walls, b = w.bodies, k = wl.type.findIndex((type, n) => !type && !(wl.charge[n] > 0));
  if (k < 0) return false;
  wl.type[k] = WALL.barrier; wl.owner[k] = i; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1); wl.hp[k] = wl.maxHp[k] = GANG.door.hp;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL); wl.els[k * N_EL + EL.shield - 1] = 1;
  setDoor(w, k, b.x[i] + cosTurns(b.face[i]) * GANG.door.ahead, b.y[i] + sinTurns(b.face[i]) * GANG.door.ahead, b.face[i]);
  return true;
}
/** Door k falls flat: nobody holds it up any more, or it is broken. */
export function dropDoor(w: World, k: number, broken = false): void {
  const wl = w.walls;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.coachDoor, who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, x2: wl.x2[k] - wl.x1[k], y2: wl.y2[k] - wl.y1[k], amount: broken ? 2 : 1 });
  wl.type[k] = WALL.none;
}

/** Whom her door is for: the nearest crossbowman, else the captain. */
function wardOf(w: World, i: number): number {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    if (!lives(w, j) || flees(w, j) || (b.arch[j] !== ARCH.crossbow && b.arch[j] !== ARCH.captain)) continue;
    const d = len(b.x[j] - b.x[i], b.y[j] - b.y[i]) + (b.arch[j] === ARCH.captain ? 30 : 0);
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}
/** The crossbowman who stands behind door k: the one nearest to it. */
function behindDoor(w: World, k: number): number {
  const b = w.bodies, wl = w.walls, x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
  let best = -1, bd = Infinity;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) { const d = isA(w, j, ARCH.crossbow) && !flees(w, j) ? len(b.x[j] - x, b.y[j] - y) : Infinity; if (d < bd) { bd = d; best = j; } }
  return best;
}

function carries(w: World, i: number, turn: Turn, walk: Walk): boolean {
  const g = w.gang!, b = w.bodies, D = GANG.door, k = doorOf(w, i), [t, d] = quarry(w, i), plan = planOf(w, i), walksIn = plan === PLAN.door || plan === PLAN.pin || (plan === PLAN.rope && g.land[LAND.rope] > 0);
  if (k < 0 || t < 0) { g.does[i] = GANGS.no; return false; }
  if (plan === PLAN.whistle && (g.does[i] === GANGS.no || g.does[i] === GANGS.down)) return false; // she comes like everybody, and a door that stands is left standing
  const wl = w.walls, x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2, to = atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]), a = ARCHETYPES[b.arch[i]];
  if (g.does[i] === GANGS.down) {
    const ward = behindDoor(w, k), hx = b.x[t] - x, hy = b.y[t] - y, face = atan2Turns(wl.x2[k] - wl.x1[k], wl.y1[k] - wl.y2[k]);
    const useful = !walksIn && ward >= 0 && Math.abs(angleDiff(atan2Turns(hy, hx), face)) < 0.17 && len(hx, hy) < D.far + 1;
    g.t[i] = useful ? 0 : g.t[i] + 1;
    if (b.ai[i] !== AI.approach) return false; // (in the middle of a blow)
    if (d < D.fists) return false;
    if (g.t[i] > T(walksIn ? 0.1 : D.idle)) {
      const sx = x - cosTurns(face) * D.ahead, sy = y - sinTurns(face) * D.ahead;
      if (len(sx - b.x[i], sy - b.y[i]) > 0.5) { walk(sx, sy, runOf(w, i) || a.speed); return true; }
      does(w, i, GANGS.lifts);
      return true;
    }
    // behind it, a step to the side, where the one she covers isn't
    const sx = x - cosTurns(face) * 1.2 - sinTurns(face) * 0.9, sy = y - sinTurns(face) * 1.2 + cosTurns(face) * 0.9;
    if (len(sx - b.x[i], sy - b.y[i]) > 0.5) walk(sx, sy, a.speed); else turn(to);
    return true;
  }
  if (g.does[i] === GANGS.sets || g.does[i] === GANGS.lifts) {
    if (++g.t[i] >= T(g.does[i] === GANGS.sets ? D.sets : D.lifts)) does(w, i, g.does[i] === GANGS.sets ? GANGS.down : GANGS.no);
    return true;
  }
  if (walksIn && b.ai[i] === AI.approach) { // the others are behind her, or she is one of those who press
    if (d > GANG.drive.near - 0.5) walk(b.x[t], b.y[t], GANG.drive.pace);
    turn(to);
    return true;
  }
  const ward = plan === PLAN.guard || plan === PLAN.escape ? captainOf(w) : wardOf(w, i);
  if (ward < 0 || b.ai[i] !== AI.approach) return false; // nobody left to cover: she comes on behind it
  const ox = b.x[t] - b.x[ward], oy = b.y[t] - b.y[ward], o = len(ox, oy) || 1, sx = b.x[ward] + (ox / o) * D.covers, sy = b.y[ward] + (oy / o) * D.covers, off = len(sx - b.x[i], sy - b.y[i]);
  const faces = Math.abs(angleDiff(b.face[i], to)) < 0.08;
  if (faces && ((off < 0.8 && d < D.far) || d < D.near)) { does(w, i, GANGS.sets); note(w, EV.coachDoor, i); return true; }
  if (off >= 0.5) walk(sx, sy, runOf(w, i) || a.speed);
  turn(to);
  return true;
}

/** Her door goes where she does, before her, while she has it in her hands. */
function holdDoor(w: World, i: number): void {
  const b = w.bodies, g = w.gang!, k = doorOf(w, i);
  if (k < 0 || g.does[i] === GANGS.down) return;
  setDoor(w, k, b.x[i] + cosTurns(b.face[i]) * GANG.door.ahead, b.y[i] + sinTurns(b.face[i]) * GANG.door.ahead, b.face[i]);
}

// ---- The fencer ----

/** Which way something is coming at fencer i from, a unit vector, or null. */
function comesAt(w: World, i: number): [number, number] | null {
  const b = w.bodies, m = w.missiles, s = w.seats, G = GANG.step;
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!m.alive[j] || m.wait[j] > 0 || m.owner[j] < 0 || b.team[m.owner[j]] !== TEAM.players || m.type[j] === MISSILE.healStone || m.type[j] === MISSILE.ham) continue;
    const v = len(m.vx[j], m.vy[j]), dx = b.x[i] - m.x[j], dy = b.y[i] - m.y[j];
    if (v < 3) continue;
    const ux = m.vx[j] / v, uy = m.vy[j] / v, on = dx * ux + dy * uy;
    if (on > 0 && on < v * G.sees && Math.abs(dx * uy - dy * ux) < b.r[i] + m.r[j] + 0.15) return [ux, uy];
  }
  for (let q = 0; q < MAX_SEATS; q++) {
    if (!s.active[q] || b.downed[q] || s.phase[q] !== PHASE.channel) continue;
    const dx = s.chanEndX[q] - b.x[q], dy = s.chanEndY[q] - b.y[q], d = len(dx, dy);
    if (d > 1 && segLen(b.x[i], b.y[i], b.x[q], b.y[q], s.chanEndX[q], s.chanEndY[q]) < b.r[i] + G.beam) return [dx / d, dy / d];
  }
  return null;
}

function fences(w: World, i: number): boolean {
  const g = w.gang!, b = w.bodies, G = GANG.step;
  if (g.does[i] === GANGS.braces) { if (++g.t[i] >= T(G.tell)) does(w, i, GANGS.steps); return true; }
  if (g.does[i] === GANGS.steps) {
    b.vx[i] = g.x[i] * G.pace; b.vy[i] = g.y[i] * G.pace;
    if (++g.t[i] >= T(G.goes)) { does(w, i, GANGS.no); g.rest[i] = T(G.rest); }
    return true;
  }
  if (g.rest[i] > 0) { g.rest[i]--; return false; }
  if (b.ai[i] !== AI.approach) return false;
  const from = comesAt(w, i);
  if (!from) return false;
  const far = G.pace * G.goes, free = [1, -1].map((k): number => (clearWay(w, b.x[i], b.y[i], b.x[i] - from[1] * k * far, b.y[i] + from[0] * k * far) ? 1 : 0));
  if (!free[0] && !free[1]) return false;
  // (round the wizard the way he was going already)
  const k = !free[1] || (free[0] && -b.vx[i] * from[1] + b.vy[i] * from[0] >= 0) ? 1 : -1;
  g.x[i] = -from[1] * k; g.y[i] = from[0] * k;
  does(w, i, GANGS.braces);
  note(w, EV.sidestep, i);
  return true;
}

/** The place of crossbowman i among those who drive wizard t: on an arc on the side `from` of them, turns, in the order they stand in now. */
function arcSpot(w: World, i: number, t: number, from: number): [number, number] {
  const b = w.bodies, at = (j: number): number => angleDiff(atan2Turns(b.y[j] - b.y[t], b.x[j] - b.x[t]), from), mine = at(i);
  let n = 1, before = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && isA(w, j, ARCH.crossbow) && planOf(w, j) === PLAN.rope) { const a = at(j); n++; if (a < mine || (a === mine && j < i)) before++; }
  const to = from + ((before + 0.5) / n - 0.5) * GANG.drive.wide;
  return [b.x[t] + cosTurns(to) * GANG.ring, b.y[t] + sinTurns(to) * GANG.ring];
}
/** A fencer who drives a wizard to the rope comes at them from the other side of it. */
function drives(w: World, i: number, walk: Walk): boolean {
  const b = w.bodies, m = planOf(w, i) === PLAN.rope && b.ai[i] === AI.approach ? ropeAt(w) : null, [t, d] = m ? quarry(w, i) : [-1, 0];
  if (!m || t < 0) return false;
  const from = atan2Turns(b.y[t] - m[1], b.x[t] - m[0]), mine = atan2Turns(b.y[i] - b.y[t], b.x[i] - b.x[t]), off = angleDiff(mine, from);
  if (!w.gang!.st[ST.go] && Math.abs(off) < GANG.drive.wide / 2) { // across from the rope, until it lies ready
    const to = from + Math.sign(off || 1) * 0.05, x = b.x[t] + cosTurns(to) * GANG.ready.off, y = b.y[t] + sinTurns(to) * GANG.ready.off;
    if (len(x - b.x[i], y - b.y[i]) > 0.6) walk(x, y, runOf(w, i)); else walk(b.x[i] + (b.x[t] - b.x[i]) * 0.01, b.y[i] + (b.y[t] - b.y[i]) * 0.01, 0.05);
    return true;
  }
  if (Math.abs(off) < GANG.drive.wide / 2 || d < 1.5) return false;
  // (round them, not through them)
  const to = mine - Math.sign(off) * Math.min(0.12, Math.abs(off)), r = Math.max(4, Math.min(d, 7));
  walk(b.x[t] + cosTurns(to) * r, b.y[t] + sinTurns(to) * r, runOf(w, i));
  return true;
}

// ---- The captain, and their plans ----

/** Is anybody of captain i's gang still up beside him? */
function hasGang(w: World, i: number): boolean {
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && lives(w, j) && ofGang(w.bodies.arch[j]) && !flees(w, j)) return true;
  return false;
}
const ours = (w: World, i: number): boolean => lives(w, i) && ofGang(w.bodies.arch[i]) && !flees(w, i);
/** How many of `arch` are ready to do something, `from` to `to` u from wizard t. */
function ready(w: World, arch: number, t: number, from = 0, to = Infinity): number {
  const b = w.bodies;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { if (!isA(w, i, arch) || flees(w, i) || !able(w, i)) continue; const d = len(b.x[i] - b.x[t], b.y[i] - b.y[t]); if (d >= from && d <= to) n++; }
  return n;
}
const captainOf = (w: World): number => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isA(w, i, ARCH.captain) && !flees(w, i)) return i; return -1; };
const freeTo = (w: World, i: number): boolean => able(w, i) && w.bodies.ai[i] === AI.approach && w.gang!.does[i] === GANGS.no;
/** Who calls a plan: the captain, or where there is none the one furthest from the wizard who has his hands free; the nearest for one that is `hot`. */
function voice(w: World, t: number, hot = false): number {
  const c = captainOf(w), b = w.bodies;
  if (c >= 0 && !hot) return freeTo(w, c) ? c : -1;
  let best = -1, bd = hot ? Infinity : -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!ours(w, i) || (hot ? !able(w, i) : !freeTo(w, i) || b.arch[i] === ARCH.roper)) continue;
    const d = len(b.x[i] - b.x[t], b.y[i] - b.y[t]);
    if (d < GANG.plans.hears.not && (hot ? d < bd : d > bd)) { bd = d; best = i; }
  }
  return best >= 0 || hot ? best : pairOf(w);
}
/** The first of a pair of ropers who could pull their rope, or -1. */
function pairOf(w: World): number {
  const g = w.gang!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const j = g.with[i]; if (j > i && isA(w, i, ARCH.roper) && able(w, i) && able(w, j) && g.rest[i] <= 0 && g.rest[j] <= 0) return i; }
  return -1;
}
/** The middle of the pair who is at the rope just now, or null. */
function ropeMid(w: World): [number, number] | null {
  const g = w.gang!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const j = g.with[i]; if (j > i && planOf(w, i) === PLAN.rope) return [(b.x[i] + b.x[j]) / 2, (b.y[i] + b.y[j]) / 2]; }
  return null;
}
/** Where the rope lies, or will. */
const ropeAt = (w: World): [number, number] | null => (w.gang!.land[LAND.rope] ? [w.gang!.land[LAND.x], w.gang!.land[LAND.y]] : ropeMid(w));
const held = (w: World, t: number): boolean => w.bodies.down[t] > 0 || w.gang!.caught[t] < T(0.5);
const shielded = (w: World, t: number): number => { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isA(w, i, ARCH.doorwoman) && !flees(w, i) && able(w, i) && doorOf(w, i) >= 0) { const d = len(b.x[i] - b.x[t], b.y[i] - b.y[t]); if (d > 7 && d < 17) return i; } return -1; };
/** She who walks at the wizard with her door, as the plan has it. */
const walker = (w: World): number => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isA(w, i, ARCH.doorwoman) && planOf(w, i) === PLAN.door && doorOf(w, i) >= 0) return i; return -1; };

/** The middle of those who press a wizard: everybody but the ropers, or them where there is nobody else. */
function pressing(w: World): { x: number; y: number; n: number } {
  const b = w.bodies;
  for (const ropers of [false, true]) {
    let x = 0, y = 0, n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && (b.arch[i] === ARCH.roper) === ropers) { x += b.x[i]; y += b.y[i]; n++; }
    if (n) return { x: x / n, y: y / n, n };
  }
  return { x: 0, y: 0, n: 0 };
}
/** The best place for a rope at wizard t just now; `only`: a way it has to lie across. */
function site(w: World, t: number, only?: readonly [number, number]): Site | null {
  const i = pairOf(w), b = w.bodies;
  if (i < 0) return null;
  const j = w.gang!.with[i], p = pressing(w);
  return ropeSite(w, t, b.x[i], b.y[i], b.x[j], b.y[j], runOf(w, i) || ARCHETYPES[ARCH.roper].speed, p.x, p.y, only);
}
function lay(w: World, q: Site | null): void {
  const L = w.gang!.land;
  L[LAND.rope] = q ? 1 : 0;
  if (q) { L[LAND.x] = q.x; L[LAND.y] = q.y; L[LAND.ax] = q.ax; L[LAND.ay] = q.ay; L[LAND.bx] = q.bx; L[LAND.by] = q.by; L[LAND.pair] = pairOf(w); }
}
/** Does the rope lie where wizard t can still come to it? */
const inTheWay = (w: World, t: number): boolean => { const L = w.gang!.land, b = w.bodies; return len(L[LAND.x] - b.x[t], L[LAND.y] - b.y[t]) < 13 && clearWay(w, b.x[t], b.y[t], L[LAND.x], L[LAND.y]); };
/** The rope is ready: one of them says so, and the others come. */
function goes(w: World, t: number): void {
  const g = w.gang!, c = g.now[NOW.caller], by = c >= 0 && ours(w, c) && able(w, c) ? c : voice(w, t, true);
  if (g.st[ST.go]) return;
  g.st[ST.go] = 1;
  if (by >= 0) shouts(g, SAID.now, by);
}
/** Do both ropers stand where the rope will be? */
function inPlace(w: World): boolean { const g = w.gang!, b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const j = g.with[i]; if (j > i && planOf(w, i) === PLAN.rope && sited(w, i, j)) return Math.max(len(g.toX[i] - b.x[i], g.toY[i] - b.y[i]), len(g.toX[j] - b.x[j], g.toY[j] - b.y[j])) < GANG.ready.near; } return false; }
/** Which way out of a corner is open to wizard t. */
function corner(w: World, t: number): void { const L = w.gang!.land, c = cornered(w, t); L[LAND.shut] = c.shut; L[LAND.ux] = c.ux; L[LAND.uy] = c.uy; }
/** Where they gather when they draw off: away from wizard t on their own side, out of sight if there is such a place. */
function rally(w: World, t: number): void {
  const L = w.gang!.land, b = w.bodies, p = pressing(w), d = len(p.x - b.x[t], p.y - b.y[t]) || 1, ux = (p.x - b.x[t]) / d, uy = (p.y - b.y[t]) / d;
  let much = -Infinity;
  for (let k = 0; k < 12; k++) {
    const c = cosTurns(k / 12), n = sinTurns(k / 12), x = b.x[t] + c * GANG.back.far, y = b.y[t] + n * GANG.back.far;
    if (!canStand(w, x, y, t)) continue;
    const v = c * ux + n * uy + (clearWay(w, b.x[t], b.y[t], x, y) ? 0 : 0.5);
    if (v > much) { much = v; L[LAND.rx] = x; L[LAND.ry] = y; }
  }
  if (much < -0.2) { L[LAND.rx] = b.x[t] + ux * GANG.back.far; L[LAND.ry] = b.y[t] + uy * GANG.back.far; }
}
/** Is every one of them who is to gather there? */
const gathered = (w: World): boolean => { const b = w.bodies, L = w.gang!.land; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (planOf(w, i) === PLAN.back && able(w, i) && b.arch[i] !== ARCH.roper && len(b.x[i] - L[LAND.rx], b.y[i] - L[LAND.ry]) > 4.5) return false; return true; };
/** How many of them are up, and not on the run. */
const upNow = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) n++; return n; };
/** The plan on is of no use any more, by what wizard t does: what would be? One after the other at most twice, then they leave it. */
function turnsTo(w: World, t: number): number {
  const g = w.gang!, now = g.now[NOW.plan];
  let best: number = GOES.off, much = 2;
  if (g.st[ST.chain] >= 2) return best;
  for (const k of [PLAN.pin, PLAN.rope, PLAN.door, PLAN.aim]) {
    if (k === now || g.again[k] > 0) continue;
    const v = PLANS[k]!.worth(w, t);
    if (v > much && PLANS[k]!.caller(w, t) >= 0) { much = v; best = k; }
  }
  return best;
}
/** The same plan, another way: somebody says so, and everybody has heard it who knew of it. */
function turned(w: World, t: number): void {
  const g = w.gang!, c = g.now[NOW.caller], by = c >= 0 && ours(w, c) && able(w, c) ? c : voice(w, t, true);
  g.st[ST.turned] = 1;
  if (by >= 0) shouts(g, SAID.turns, by);
}

const P = GANG.plans;
const PLANS: readonly (Plan | null)[] = [null,
  { // ROPE. `mark`: how often it was made to drop. They take it up again once; the second time the plan is off
    calls: P.calls, lasts: 9, again: 5, hears: P.hears.led,
    worth: (w, t) => { if (pairOf(w) < 0) return 0; const q = site(w, t); return 2.7 + (q && walks(w, t) ? Math.max(0, Math.min(1, q.score - 1)) : 0); },
    caller: voice,
    goes: (w, t, s) => {
      if (held(w, t)) return PLAN.rush;
      const m = ropeMid(w), g = w.gang!;
      if (s > GANG.ready.secs || (s > 0.6 && inPlace(w))) goes(w, t);
      if (s < 1) return GOES.on;
      if (m && g.land[LAND.rope] && g.now[NOW.mark] < 2 && g.now[NOW.t] % 15 === 0) {
        if (!inTheWay(w, t)) { // they went another way
          if (g.st[ST.turned]) return turnsTo(w, t);
          lay(w, null); turned(w, t); // (then the rope goes to them)
        } else if (s > 2.5 && !walks(w, t) && !g.st[ST.turned]) { lay(w, null); turned(w, t); } // they won't come to it: it comes to them
      }
      return !m || w.gang!.now[NOW.mark] > 1 || len(m[0] - w.bodies.x[t], m[1] - w.bodies.y[t]) > GANG.rope.gives ? GOES.failed : GOES.on;
    },
  },
  { // DOOR
    calls: P.calls, lasts: 8, again: 9, hears: P.hears.led,
    worth: (w, t) => (shielded(w, t) >= 0 && ready(w, ARCH.crossbow, t) >= 2 ? (walks(w, t) ? 2.1 : 3.2) : 0),
    caller: (w, t) => { const i = shielded(w, t); return captainOf(w) < 0 && i >= 0 && freeTo(w, i) ? i : voice(w, t); }, // (not she, while the door stands: she has to take it up first)
    goes: (w, t, s) => {
      if (held(w, t)) return PLAN.rush;
      const i = walker(w), b = w.bodies;
      if (s < 1) return GOES.on;
      if (i < 0 || !able(w, i) || !ready(w, ARCH.crossbow, t)) return GOES.failed;
      if (len(b.x[i] - b.x[t], b.y[i] - b.y[t]) > 15) return turnsTo(w, t); // (nobody walks up to who runs)
      return s > 6.5 || len(b.x[i] - b.x[t], b.y[i] - b.y[t]) < GANG.drive.near ? PLAN.aim : GOES.on;
    },
  },
  { // AIM. `mark`: when they let go, ticks
    calls: P.calls, lasts: 4, again: 8, hears: P.hears.led,
    worth: (w, t) => (captainOf(w) >= 0 && ready(w, ARCH.crossbow, t, 4, 14) >= 2 ? (walks(w, t) ? 2.3 : 2.9) : 0),
    caller: voice,
    goes: (w, t, s) => {
      const n = w.gang!.now;
      if (held(w, t)) return PLAN.rush;
      if (!n[NOW.mark]) { if (s > 2.4 || (s > 0.8 && !aims(w))) n[NOW.mark] = n[NOW.t]; } else if (n[NOW.t] > n[NOW.mark] + T(0.6)) return GOES.done;
      return GOES.on;
    },
  },
  { // WHISTLE
    calls: P.whistles, lasts: 4.5, again: 10, hears: P.hears.led,
    worth: (w, t) => { const c = captainOf(w); return c >= 0 && hasGang(w, c) && len(w.bodies.x[c] - w.bodies.x[t], w.bodies.y[c] - w.bodies.y[t]) < P.hears.led && ready(w, ARCH.fencer, t, 0, 12) + ready(w, ARCH.roper, t, 0, 12) + ready(w, ARCH.doorwoman, t, 0, 12) >= 2 ? (w.bodies.hp[t] < w.bodies.maxHp[t] / 2 ? 4 : 3.3) : 0; },
    caller: (w) => { const c = captainOf(w); return c >= 0 && freeTo(w, c) ? c : -1; },
    goes: () => GOES.on,
  },
  { // RUSH
    calls: 0, lasts: 2.4, again: 4, hears: 11,
    worth: (w, t) => (held(w, t) && ready(w, ARCH.fencer, t, 0, 11) + ready(w, ARCH.roper, t, 0, 11) + ready(w, ARCH.doorwoman, t, 0, 8) ? 9 : 0),
    caller: (w, t) => voice(w, t, true),
    goes: () => GOES.on,
  },
  { // PIN
    calls: P.calls, lasts: 7, again: 7, hears: P.hears.led,
    worth: (w, t) => {
      if (ready(w, ARCH.fencer, t, 0, 15) + ready(w, ARCH.crossbow, t, 0, 15) + ready(w, ARCH.doorwoman, t, 0, 15) < 3) return 0;
      const c = cornered(w, t);
      return c.shut < GANG.pin.shut || c.shut > 0.9 ? 0 : 3 + 2 * (c.shut - GANG.pin.shut);
    },
    caller: voice,
    goes: (w, t, s) => {
      const g = w.gang!;
      if (held(w, t)) return PLAN.rush;
      if (s < 0.5 || g.now[NOW.t] % 15) return GOES.on;
      corner(w, t);
      return g.land[LAND.shut] < GANG.pin.out ? turnsTo(w, t) : GOES.on;
    },
  },
  { // COVER
    calls: 0, lasts: GANG.cover.secs, again: 14, hears: P.hears.led,
    worth: (w) => (w.gang!.harm[0] > GANG.cover.harm && upNow(w) >= 3 ? 4.4 : 0),
    caller: (w, t) => voice(w, t, true),
    goes: () => GOES.on,
  },
  { // GUARD
    calls: 0, lasts: 3, again: 8, hears: P.hears.led,
    worth: (w, t) => { const c = captainOf(w), b = w.bodies; return c >= 0 && len(b.x[c] - b.x[t], b.y[c] - b.y[t]) < GANG.guard.near && upNow(w) >= 3 ? 5 : 0; },
    caller: (w) => { const c = captainOf(w); return c >= 0 && able(w, c) ? c : -1; },
    goes: () => GOES.on,
  },
  { // BACK
    calls: 0, lasts: 6, again: 30, hears: P.hears.led,
    worth: (w, t) => { const g = w.gang!, n = upNow(w), b = w.bodies, p = pressing(w); return !g.st[ST.backs] && n >= GANG.back.least && n <= g.st[ST.most] * GANG.back.left && (!g.st[ST.all] || captainOf(w) >= 0) && len(p.x - b.x[t], p.y - b.y[t]) < GANG.back.far ? 4.8 : 0; },
    caller: (w, t) => voice(w, t, true),
    goes: (w, t, s) => (held(w, t) ? PLAN.rush : s > 1.5 && gathered(w) ? GOES.done : GOES.on),
  },
  { // ESCAPE
    calls: 0, lasts: 9, again: 60, hears: P.hears.led, cuts: true,
    worth: (w) => { const c = captainOf(w), b = w.bodies; return c >= 0 && !w.gang!.st[ST.saved] && b.hp[c] < b.maxHp[c] * GANG.escape.left && hasGang(w, c) ? 8 : 0; },
    caller: (w) => { const c = captainOf(w); return c >= 0 && able(w, c) ? c : -1; },
    goes: (w, _, s) => {
      const c = captainOf(w), b = w.bodies;
      if (s < GANG.escape.secs || c < 0 || nearestWizard(w, b.x[c], b.y[c])[1] < GANG.escape.gone) return GOES.on;
      w.gang!.st[ST.beat] = 1; loseHeart(w); // (he is away, and that is the end of it for the others too)
      return GOES.done;
    },
  },
];
/** A new plan is begun: what the ground gives for it. */
function surveys(w: World, plan: number): void {
  const g = w.gang!, t = g.now[NOW.seat], L = g.land;
  g.st[ST.turned] = g.st[ST.go] = 0; g.st[ST.chain] = g.now[NOW.quick] ? g.st[ST.chain] + 1 : 0;
  L[LAND.rope] = 0;
  if (plan === PLAN.rope && walks(w, t)) { const q = site(w, t); if (q && q.score >= (q.gap ? GANG.ready.gap : GANG.ready.worth)) lay(w, q); }
  if (plan === PLAN.pin) { corner(w, t); lay(w, site(w, t, [L[LAND.ux], L[LAND.uy]])); }
  if (plan === PLAN.cover) g.harm[0] = 0;
  if (plan === PLAN.escape) g.st[ST.saved] = 1;
  if (plan === PLAN.back) { g.st[ST.backs] = 1; rally(w, t); const b = w.bodies, d = len(L[LAND.rx] - b.x[t], L[LAND.ry] - b.y[t]) || 1; lay(w, site(w, t, [(L[LAND.rx] - b.x[t]) / d, (L[LAND.ry] - b.y[t]) / d])); }
}
/** Body i's place in a ring round the open side of wizard t's corner, `r` u off, in the order they stand in now. */
function shutSpot(w: World, i: number, t: number, r: number): [number, number] {
  const b = w.bodies, L = w.gang!.land, out = atan2Turns(L[LAND.uy], L[LAND.ux]), at = (j: number): number => angleDiff(atan2Turns(b.y[j] - b.y[t], b.x[j] - b.x[t]), out), mine = at(i);
  let n = 1, before = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && planOf(w, j) === PLAN.pin && ours(w, j) && b.arch[j] !== ARCH.roper && b.arch[j] !== ARCH.captain) { const a = at(j); n++; if (a < mine || (a === mine && j < i)) before++; }
  const to = out + ((before + 0.5) / n - 0.5) * Math.min(0.75, 1 - L[LAND.shut]);
  return [b.x[t] + cosTurns(to) * r, b.y[t] + sinTurns(to) * r];
}
/** Away from the nearest wizard, where the way is free. */
function runsFrom(w: World, i: number, walk: Walk, pace: number): void {
  const b = w.bodies, [s] = nearestWizard(w, b.x[i], b.y[i]), away = s < 0 ? b.face[i] : atan2Turns(b.y[i] - b.y[s], b.x[i] - b.x[s]) + (((i * 0.618034) % 1) - 0.5) * 0.12;
  for (const by of [0, 0.08, -0.08, 0.17, -0.17, 0.25, -0.25]) {
    const x = b.x[i] + cosTurns(away + by) * 3, y = b.y[i] + sinTurns(away + by) * 3;
    if (clearWay(w, b.x[i], b.y[i], x, y)) { walk(x, y, Math.max(ARCHETYPES[b.arch[i]].speed, runOf(w, i)) * pace); return; }
  }
}
/** What body i does in the plans that send it off: true when that is all it does. */
function sentOff(w: World, i: number, turn: Turn, walk: Walk): boolean {
  const g = w.gang!, b = w.bodies, plan = planOf(w, i), arch = b.arch[i], s = g.now[NOW.t] / T(1), run = Math.max(ARCHETYPES[arch].speed, runOf(w, i));
  if (b.ai[i] === AI.cooldown && b.aiT[i] >= T(ARCHETYPES[arch].cooldown)) { b.ai[i] = AI.approach; b.aiT[i] = 0; }
  if (b.ai[i] !== AI.approach && b.ai[i] !== AI.cooldown) return false; // (in the middle of a blow or a shot)
  if (g.does[i] === GANGS.braces || g.does[i] === GANGS.steps || g.does[i] === GANGS.sets || g.does[i] === GANGS.lifts) return false; // (or of a step, or of setting down the door)
  const go = (x: number, y: number, near: number): void => { const [t] = nearestWizard(w, b.x[i], b.y[i]); if (len(x - b.x[i], y - b.y[i]) > near) walk(x, y, run); else if (t >= 0) turn(atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i])); };
  if (plan === PLAN.cover && g.does[i] !== GANGS.down) {
    if (arch === ARCH.crossbow && s > GANG.cover.bows && b.ai[i] === AI.approach) return false;
    go(g.hideX[i], g.hideY[i], 0.4);
    return true;
  }
  if (plan === PLAN.back && !(arch === ARCH.roper && g.land[LAND.rope])) {
    const L = g.land, turnOff = (i * 0.618034) % 1; // (not all on one spot)
    go(L[LAND.rx] + cosTurns(turnOff) * 2.5, L[LAND.ry] + sinTurns(turnOff) * 2.5, 0.6);
    return true;
  }
  if ((plan === PLAN.guard || plan === PLAN.escape) && arch === ARCH.captain) { runsFrom(w, i, walk, plan === PLAN.escape ? GANG.escape.pace : 1); return true; }
  if (plan === PLAN.pin && arch === ARCH.fencer && s < GANG.pin.waits) { const [t] = quarry(w, i); if (t >= 0) { go(...shutSpot(w, i, t, GANG.pin.near), 0.5); return true; } }
  return false;
}

/** Is one of the crossbows still on the way to where he shoots from, or reloading? */
function aims(w: World): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isA(w, i, ARCH.crossbow) && planOf(w, i) === PLAN.aim && able(w, i) && b.ai[i] !== AI.approach) return true;
  return false;
}
/** Does crossbowman i keep his shot, since they shoot together? From the call on, so that nobody lets go between the door and the word. */
export const holdsShot = (w: World, i: number): boolean => { const p = planOf(w, i), n = w.gang!.now; return w.bodies.arch[i] === ARCH.crossbow && (p === PLAN.door || (p === PLAN.rope && !w.gang!.st[ST.go]) || (n[NOW.plan] === PLAN.aim && !n[NOW.mark] && (!n[NOW.told] || w.gang!.heard[i] >= 0))); };

const BAND = (w: World): Band => ({
  crew: w.gang!, plans: PLANS, ours, able,
  gaps: (([done, failed]) => ({ done, failed }))(captainOf(w) >= 0 ? P.gap.led : P.gap.not),
  hears: (_w, i, plan) => {
    const b = w.bodies;
    if (w.gang!.does[i] === GANGS.calls || w.gang!.does[i] === GANGS.whistles || w.gang!.does[i] === GANGS.looks) does(w, i, GANGS.no);
    if (plan === PLAN.cover) { // behind what there is, else further off, each another way
      const t = w.gang!.now[NOW.seat], q = coverFrom(w, i, t), to = atan2Turns(b.y[i] - b.y[t], b.x[i] - b.x[t]) + (((i * 0.618034) % 1) - 0.5) * 0.3;
      w.gang!.hideX[i] = q ? q[0] : b.x[i] + cosTurns(to) * 3.5; w.gang!.hideY[i] = q ? q[1] : b.y[i] + sinTurns(to) * 3.5;
    }
    if (plan !== PLAN.whistle && plan !== PLAN.rush) return;
    if (b.arch[i] === ARCH.fencer) w.gang!.rest[i] = 0; // everybody is ready at once
    if (b.arch[i] === ARCH.crossbow && b.ai[i] === AI.cooldown) { b.ai[i] = AI.approach; b.aiT[i] = T(1); }
  },
  tells: (_w, what, plan) => {
    const g = w.gang!, who = g.now[NOW.caller], whistles = plan === PLAN.whistle;
    if (what === 0) surveys(w, plan);
    if (what === 0 && PLANS[plan]!.calls) does(w, who, whistles ? GANGS.whistles : GANGS.calls);
    if (what === 3) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && able(w, i) && g.does[i] === GANGS.no && (w.bodies.ai[i] === AI.approach || w.bodies.ai[i] === AI.cooldown) && planOf(w, i) && w.bodies.arch[i] !== ARCH.roper) does(w, i, GANGS.looks);
    const points = (g.does[who] === GANGS.calls || g.does[who] === GANGS.whistles) && who >= 0;
    if (what && points) does(w, who, GANGS.no);
    if (whistles ? what < 2 || (what === 3 && !g.now[NOW.told]) : true) note(w, whistles ? EV.whistle : EV.gangPlan, Math.max(0, who), whistles ? Math.min(2, what) : plan * 10 + what);
  },
});

/** What was shouted last, as long as it can still be read: by whom, and the words. */
export function gangLine(w: World): { key: string; who: string; text: string; body: number; at: [number, number]; shout: true } | undefined {
  const g = w.gang, n = g?.now;
  if (!g || !n || n[NOW.saidT] > T(1.5) || n[NOW.sayer] < 0 || !lives(w, n[NOW.sayer]) || !n[NOW.said]) return undefined;
  const from = (n[NOW.said] === SAID.calls ? CALLS : n[NOW.said] === SAID.turns ? TURNS : n[NOW.said] === SAID.now ? NOWS : FAILS)[n[NOW.saidPlan]], i = n[NOW.sayer];
  return from?.length ? { key: `gang/${n[NOW.says]}`, who: ARCHETYPES[w.bodies.arch[i]].name, text: from[n[NOW.says] % from.length], body: i, at: [w.bodies.x[i], w.bodies.y[i]], shout: true } : undefined;
}
const CALLS: readonly (readonly string[])[] = [[], ['To the rope!', 'Get the rope up!', 'Rope, quick!'], ['Behind the door!', 'The door first!'], ['Hold it...', 'All together!'], ['Fweeeet!'], ['Get in there!', 'Now!'], ['Shut them in!', 'Against the rocks!'], ['Get down!', 'Take cover!'], ['To me!', 'Keep them off me!'], ['Fall back!', 'Back, all of you!'], ['Cover me!', 'Hold them there!']];
const NOWS: readonly (readonly string[])[] = [[], ['Now!', 'Go, go!', 'Drive them!']];
const TURNS: readonly (readonly string[])[] = [[], ['Other way!', 'Over there!', 'After them!']];
const FAILS: readonly (readonly string[])[] = [[], ['No good!', 'Leave it!', 'Lost them!'], ['Back, back!', 'The door!'], ['Who shot?'], [], [], ['They got out!'], [], [], [], []];

// ---- For enemies.ts ----

type Strike = (w: World, src: number, t: number, dmg: number, knock: number, dx: number, dy: number) => void;
type Turn = (face: number) => void;
type Walk = (x: number, y: number, pace: number) => void;
/** × body i's pace, as a part of the gang. */
export const gangPace = (w: World, i: number): number => (w.gang && ofGang(w.bodies.arch[i]) && goesIn(w, i) ? GANG.plans.pace : 1);

/** What they plan together, before anybody moves. `strike`: a plain blow (enemies.ts). */
export function tickGang(w: World, strike: Strike): void {
  const g = w.gang, b = w.bodies;
  if (!g) return;
  for (let s = 0; s < MAX_SEATS; s++) g.caught[s]++;
  let all = 0, lost = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { if (b.kind[i] !== KIND.enemy || !ofGang(b.arch[i])) continue; all += b.maxHp[i]; lost += Math.max(0, g.was[i] - Math.max(0, b.hp[i])); g.was[i] = Math.max(0, b.hp[i]); }
  g.harm[0] = g.harm[0] * (1 - 1 / T(2.5)) + (all ? lost / all : 0);
  heart(w);
  tickPlans(w, BAND(w));
  pack.length = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (lives(w, i) && !flees(w, i) && b.target[i] >= 0) pack.push(i);
  ropes(w, strike);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (isA(w, i, ARCH.doorwoman) && !flees(w, i)) {
      if (doorOf(w, i) < 0 && g.rest[i] === 0 && takeDoor(w, i)) g.rest[i] = -1; // (she has one, and no other after it)
      holdDoor(w, i);
    }
    if (!able(w, i) && g.does[i]) { // floored, stunned or frozen: whatever it was at is over
      if (g.does[i] === GANGS.looks) does(w, i, GANGS.no);
      else if (g.does[i] === GANGS.braces || g.does[i] === GANGS.steps) { does(w, i, GANGS.no); g.rest[i] = T(GANG.step.rest); }
    }
  }
  for (let i = 0; i < MAX_BODIES; i++) { g.lx[i] = b.x[i]; g.ly[i] = b.y[i]; }
}

/** What enemy i does as one of the gang instead of what it would do: true when that is all it does this tick. */
export function gangWork(w: World, i: number, turn: Turn, walk: Walk): boolean {
  const g = w.gang!, b = w.bodies, arch = b.arch[i];
  if (!ofGang(arch)) return false;
  if (flees(w, i)) {
    const [, d] = nearestWizard(w, b.x[i], b.y[i]), F = GANG.flee;
    if (++g.t[i] > T(F.secs) && d > F.gone / 2 || d > F.gone || g.t[i] > T(F.secs * 2)) { b.kind[i] = KIND.none; return true; }
    runsFrom(w, i, walk, F.pace);
    return true;
  }
  if (g.does[i] === GANGS.calls || g.does[i] === GANGS.whistles || g.does[i] === GANGS.looks) {
    const [t] = nearestWizard(w, b.x[i], b.y[i]);
    g.t[i]++;
    if (g.does[i] === GANGS.looks && g.t[i] > T(GANG.looks)) { does(w, i, GANGS.no); return false; }
    if (t >= 0) turn(atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]));
    return true;
  }
  if (sentOff(w, i, turn, walk)) return true;
  if (arch === ARCH.roper) {
    const j = g.with[i];
    if (j < 0 || goesIn(w, i)) return false; // alone, or when they all go in, he has his cudgel
    const [t, d] = quarry(w, i);
    if (t < 0) return false;
    if (b.ai[i] !== AI.approach) { b.ai[i] = AI.approach; b.aiT[i] = 0; }
    if (g.does[i] === GANGS.pulls || g.does[i] === GANGS.taut) {
      turn(atan2Turns(b.y[j] - b.y[i], b.x[j] - b.x[i]));
      if (g.does[i] === GANGS.taut && (g.x[i] || g.y[i])) { b.vx[i] = g.toX[i]; b.vy[i] = g.toY[i]; }
      return true;
    }
    if (len(g.toX[i] - b.x[i], g.toY[i] - b.y[i]) > 0.4) walk(g.toX[i], g.toY[i], runOf(w, i) || ARCHETYPES[arch].speed);
    else turn(atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]));
    return d < Infinity;
  }
  if (arch === ARCH.doorwoman) return carries(w, i, turn, walk);
  return arch === ARCH.fencer && (fences(w, i) || drives(w, i, walk));
}

/** Where crossbowman or captain i stands to fight (tx, ty), wizard t; undefined: as anybody would. */
export function gangSpot(w: World, i: number, t: number, tx: number, ty: number): [number, number] | undefined {
  const b = w.bodies, arch = b.arch[i];
  if (!w.gang || t >= MAX_SEATS) return undefined;
  if (arch === ARCH.captain) return len(tx - b.x[i], ty - b.y[i]) < GANG.plans.fists || allComing(w) || !hasGang(w, i) ? [tx, ty] : undefined;
  if (arch !== ARCH.crossbow) return undefined;
  const plan = planOf(w, i);
  if (plan === PLAN.rope) { const m = ropeAt(w); if (m) return arcSpot(w, i, t, atan2Turns(ty - m[1], tx - m[0])); }
  if (plan === PLAN.pin) return shutSpot(w, i, t, GANG.ring - 1);
  if (plan === PLAN.door) {
    const q = walker(w);
    if (q >= 0) { // in twos behind her, out of the wizard's sight
      let nth = 0;
      for (let j = MAX_SEATS; j < i; j++) if (isA(w, j, ARCH.crossbow) && planOf(w, j) === PLAN.door) nth++;
      const d = len(b.x[q] - tx, b.y[q] - ty) || 1, ux = (b.x[q] - tx) / d, uy = (b.y[q] - ty) / d, back = 1.3 + 0.9 * Math.floor(nth / 2), side = nth % 2 ? 0.5 : -0.5;
      return [b.x[q] + ux * back - uy * side, b.y[q] + uy * back + ux * side];
    }
  }
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!isCoachDoor(w, k) || behindDoor(w, k) !== i || w.gang.does[w.walls.owner[k]] !== GANGS.down) continue;
    const x = (w.walls.x1[k] + w.walls.x2[k]) / 2, y = (w.walls.y1[k] + w.walls.y2[k]) / 2, d = len(x - tx, y - ty) || 1, far = d + 1.2;
    if (d < GANG.door.near || d > ARCHETYPES[arch].reach - 2) break;
    return [tx + ((x - tx) / d) * far, ty + ((y - ty) / d) * far];
  }
  return ringSpot(w, i, t, GANG.ring, 1) ?? undefined;
}
