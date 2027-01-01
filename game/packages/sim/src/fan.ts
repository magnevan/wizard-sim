/**
 * How a pack comes at you: each goblin takes a place in a fan round its target instead of walking straight in, so three
 * come from one side and nine from all round, and each walks at its own pace with a slight weave.
 *
 * Only so many fit round one body (FAN.fit): the nearest go in, and the rest prowl a few steps off until a place comes free,
 * or go for somebody else with room. In a pack some also skulk, a few at a time: they circle out there, stand, and rush in.
 *
 * It only bends the path. Close up they come straight in; one with no clear way to its target, or to where the bend
 * would take it, walks by the nav field as ever; and an order or a mode's post never comes here (enemies.ts).
 * Everything follows from where the bodies stand, their slots and the clock, so it adds nothing to a world's state.
 * why: design/2026-12-23-goblins-fan-out
 */
import { ARCHETYPES } from './archetypes';
import { FAN, HUNT } from './config';
import { angleDiff, len } from './geom';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { keepOut } from './body-ticks';
import { clearWay } from './nav';
import { clearRoles, cutsOff, lookRound, openTo, wayAt, sharesOut, standOff, standsOff, surround } from './roles';
import { workAdd } from './work';
import { AI, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

/** A share of 0..1 that is slot i's own, `k` for several of them. */
const own = (i: number, k: number): number => { const v = i * 0.6180339887 + k * 0.3819660113; return v - Math.floor(v); };

/** Slot i's own pace, as a multiple of its archetype's: up to FAN.uneven either way. */
export const paceOf = (w: World, i: number): number => (ARCHETYPES[w.bodies.arch[i]].fans ? 1 + FAN.uneven * (2 * own(i, 0) - 1) : 1);

// Scratch, worked out afresh by each tick's planFan (not state): how far round its target each body has yet to go, turns, on its
// way in (toGo) and once it is there (toEdge: no nearer its neighbours than they are wide, or `spread` would push it off again).
const toGo = new Float64Array(MAX_BODIES), toEdge = new Float64Array(MAX_BODIES), bearing = new Float64Array(MAX_BODIES), near = new Float64Array(MAX_BODIES);
/** Whether each body has to wait for a place at its target, and how many places are taken at each. */
const waits = new Uint8Array(MAX_BODIES), goingIn = new Uint8Array(MAX_BODIES);
/** What each body does of its turn at skulking: circling, standing to watch, or rushing in after it. */
const skulk = new Uint8Array(MAX_BODIES);
const SKULK = { no: 0, circle: 1, watch: 2, rush: 3 } as const;
const comers: number[] = [], pack: number[] = [], out: number[] = [], lurkers: number[] = [], big: number[] = [];
const byNear = (i: number, j: number): number => near[i] - near[j] || i - j;
const byBearing = (i: number, j: number): number => bearing[i] - bearing[j] || i - j;

/** The angle at which body i and one like it stand clear of each other, both at body t: turns. */
function elbow(w: World, i: number, t: number): number {
  const s = Math.min(0.99, (ARCHETYPES[w.bodies.arch[i]].space ?? 0) / (w.bodies.r[i] + keepOut(w, t)));
  return 2 * atan2Turns(s, Math.sqrt(1 - s * s));
}

/** Once a tick, before anyone walks: everyone's place in the fan round the body it went for last tick. */
export function planFan(w: World): void {
  const b = w.bodies, n = b.kind.length;
  toGo.fill(0); toEdge.fill(0); waits.fill(0); goingIn.fill(0); skulk.fill(0); clearRoles();
  if (!FAN.gap) return;
  comers.length = 0;
  // (one that is frozen, stunned or floored holds no place: somebody else steps in)
  for (let i = MAX_SEATS; i < n; i++) if (b.kind[i] === KIND.enemy && b.target[i] >= 0 && (ARCHETYPES[b.arch[i]].fans || standsOff(w, i)) && !b.frozen[i] && !b.stun[i] && !b.down[i]) comers.push(i);
  if (comers.length < 2) return;
  let asked = 0;
  for (let t = 0; t < n; t++) {
    if (b.kind[t] !== KIND.wizard && b.kind[t] !== KIND.ally) continue;
    pack.length = 0; out.length = 0; big.length = 0;
    const shares = sharesOut(w, t), from = shares ? HUNT.back * 3 : FAN.from;
    asked += comers.length;
    for (const i of comers) {
      if (b.target[i] !== t) continue;
      const dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = len(dx, dy);
      if (d > from || (!shares && !ARCHETYPES[b.arch[i]].fans)) continue;
      bearing[i] = atan2Turns(dy, dx);
      near[i] = d - (b.ai[i] === AI.approach ? 0 : FAN.keep); // one already at its blows keeps its place
      (ARCHETYPES[b.arch[i]].fans ? pack : big).push(i);
    }
    goingIn[t] = FAN.fit ? Math.min(pack.length, FAN.fit) : pack.length; // whoever skulks counts: it is still after this one
    if (shares) { shareOut(w, t); continue; }
    lurk(w, t);
    if (FAN.fit && pack.length > FAN.fit) {
      pack.sort(byNear);
      const rest = pack.splice(FAN.fit);
      for (const i of rest) { waits[i] = 1; out.push(i); }
    }
    places(w, t, pack);
    places(w, t, out);
  }
  workAdd('fan bodies', asked);
}

/** Body t's pack by roles.ts: the front rank's places all round it, the second rank's behind them, and the fan for who goes straight in. */
function shareOut(w: World, t: number): void {
  pack.sort(byNear);
  const front = pack.slice(0, HUNT.block), second = pack.slice(HUNT.block), b = w.bodies;
  lookRound(w, t);
  for (const i of [...pack, ...big]) bearing[i] = openTo(bearing[i]); // (so that evenly round means evenly over the ways that are open)
  let gap = 1;
  if (front.length > 1) { front.sort(byBearing); gap = bearing[front[0]] - bearing[front[front.length - 1]] + 1; for (let k = 1; k < front.length; k++) gap = Math.max(gap, bearing[front[k]] - bearing[front[k - 1]]); }
  places(w, t, front, 1); places(w, t, second, 1); places(w, t, big, 1);
  for (const i of [...pack, ...big]) { const to = wayAt(bearing[i] + toGo[i]); bearing[i] = atan2Turns(b.y[i] - b.y[t], b.x[i] - b.x[t]); toGo[i] = angleDiff(to, bearing[i]); }
  if (big.length) standOff(w, t, big, toGo);
  surround(w, t, pack, front.length, gap, toGo);
  const inside = pack.filter((i) => !cutsOff(i, t));
  for (const i of inside) toGo[i] = toEdge[i] = 0;
  places(w, t, inside);
}

/** How far slot i is into its round of FAN.turns, s: it skulks for the first FAN.lurk of them. */
const intoTurn = (w: World, i: number): number => (w.clock[0] / 60 + FAN.turns * own(i, 7)) % FAN.turns;
const byTurn = (w: World) => (i: number, j: number): number => intoTurn(w, j) - intoTurn(w, i) || i - j;

/**
 * Takes those whose turn it is to skulk round body t out of `pack` and into `out`: a third of it at most, whoever began first.
 * One with its target in reach though it has had time to back off (you walked up to it) doesn't: it strikes.
 */
function lurk(w: World, t: number): void {
  if (!FAN.lurk || pack.length < FAN.pack) return;
  const b = w.bodies;
  lurkers.length = 0;
  for (const i of pack) {
    const s = intoTurn(w, i);
    if (b.ai[i] !== AI.approach || s >= FAN.lurk + 1.5) continue;
    const d = len(b.x[i] - b.x[t], b.y[i] - b.y[t]);
    if (d > FAN.ring + 3) continue;
    if (s < FAN.lurk) { if ((s < 2 || d - b.r[i] - keepOut(w, t) > ARCHETYPES[b.arch[i]].reach) && clearWay(w, b.x[i], b.y[i], b.x[t], b.y[t])) lurkers.push(i); }
    else skulk[i] = SKULK.rush;
  }
  lurkers.sort(byTurn(w));
  lurkers.length = Math.min(lurkers.length, Math.floor(pack.length / 3));
  for (const i of lurkers) {
    pack.splice(pack.indexOf(i), 1);
    out.push(i);
    waits[i] = 1; skulk[i] = intoTurn(w, i) < FAN.lurk - 0.6 ? SKULK.circle : SKULK.watch;
  }
}

/** Body i's pace while it waits, as a share of its walk: it steps back from a fight faster than it prowls. */
export const prowlPace = (i: number, d: number): number => (skulk[i] === SKULK.circle && d < FAN.ring ? 1 : 0.7);

/** Body i's pace on its way in, as a multiple of its walk: it rushes when its turn at skulking is just over. */
export const rushOf = (i: number): number => (skulk[i] === SKULK.rush ? FAN.rush : 1);

/** Everyone's place in the fan that `pack` makes round body t, `each` of a turn from the next at most. */
function places(w: World, t: number, pack: number[], each = FAN.gap / 360): void {
  const m = pack.length;
  if (m < 2) return;
  pack.sort(byBearing);
  // in order round the target from the far side of the widest gap, so nobody has to cross anybody
  let first = 0, widest = -1;
  for (let k = 0; k < m; k++) {
    const gap = k ? bearing[pack[k]] - bearing[pack[k - 1]] : bearing[pack[0]] - bearing[pack[m - 1]] + 1;
    if (gap > widest) { widest = gap; first = k; }
  }
  const from = bearing[pack[first]], gap = Math.min(each, 1 / m), edge = Math.min(Math.max(gap, elbow(w, pack[0], t)), 1 / m);
  const round = (k: number): number => { const a = bearing[pack[(first + k) % m]] - from; return a < 0 ? a + 1 : a; };
  let mid = 0;
  for (let k = 0; k < m; k++) mid += round(k) / m;
  for (let k = 0; k < m; k++) {
    const i = pack[(first + k) % m], place = k - (m - 1) / 2, now = round(k);
    toGo[i] = mid + place * gap - now;
    toEdge[i] = mid + place * edge - now;
  }
}

/** Does body i have to wait for a place at its target? */
export const waiting = (i: number): boolean => waits[i] === 1;

/**
 * How much further off body t seems to goblin i for having no room (u): nothing if it goes in there already, and a little
 * more if it waits for somebody else, so that between two with no room it stays with its own.
 * One that skulks keeps to its own while it does, though it may pass nearer to somebody else.
 */
export function crowdedOut(w: World, i: number, t: number): number {
  const own = w.bodies.target[i] === t;
  if (own && skulk[i]) return -FAN.detour;
  if (!FAN.fit || !ARCHETYPES[w.bodies.arch[i]].fans || goingIn[t] < FAN.fit) return 0;
  return !own ? FAN.detour + FAN.keep : waits[i] ? FAN.detour : 0;
}

/**
 * Where body i, waiting, goes while its target is at (tx, ty): its own distance off and its own place in the ring of those who
 * wait, moving on a little every couple of seconds and standing to watch in between (so it needs no side step); one that skulks backs off, then keeps circling. `walked`: it
 * was on its way already. null: it stands, or it is still far out and comes on as ever (`far`).
 */
export function prowl(w: World, i: number, tx: number, ty: number, walked: boolean): { spot: [number, number] | null; far: boolean } {
  const b = w.bodies, dx = b.x[i] - tx, dy = b.y[i] - ty, d = len(dx, dy) || 1, r = FAN.ring + 1.2 * own(i, 3);
  if (d > r + 2) return { spot: null, far: true };
  if (skulk[i] === SKULK.watch) return { spot: null, far: false };
  const beat = Math.floor(w.clock[0] / (110 + 70 * own(i, 4)) + own(i, 5)), hop = 0.07 * (2 * own(i + beat * 7, 6) - 1);
  const turn = skulk[i] === SKULK.circle ? (own(i, 8) < 0.5 ? -0.1 : 0.1) * Math.min(1, (d / r) * (d / r)) : Math.max(-0.12, Math.min(0.12, toGo[i] + hop)), c = cosTurns(turn), s = sinTurns(turn);
  const x = tx + ((dx * c - dy * s) / d) * r, y = ty + ((dx * s + dy * c) / d) * r;
  const go = len(x - b.x[i], y - b.y[i]) > (walked ? 0.3 : 1) && clearWay(w, b.x[i], b.y[i], x, y);
  return { spot: go ? [x, y] : null, far: false };
}

/** Which way body i looks as it prowls to `spot`: along its path, turned as far towards its target at (tx, ty) as its walk allows (it has no side step). */
export function prowlFace(w: World, i: number, spot: [number, number], tx: number, ty: number): number {
  const b = w.bodies, path = atan2Turns(spot[1] - b.y[i], spot[0] - b.x[i]);
  return path + Math.max(-0.12, Math.min(0.12, angleDiff(atan2Turns(ty - b.y[i], tx - b.x[i]), path)));
}

/** Where body i walks now on its way to its target at (tx, ty), `gap` u short of its reach; null: straight there. */
export function fanSpot(w: World, i: number, tx: number, ty: number, gap: number): [number, number] | null {
  const b = w.bodies;
  if (!ARCHETYPES[b.arch[i]].fans || gap <= 0) return null;
  const dx = tx - b.x[i], dy = ty - b.y[i], d = len(dx, dy), most = FAN.turn / 360;
  const round = Math.max(-most, Math.min(most, toGo[i] * FAN.eager)) * Math.min(1, gap / FAN.straight);
  const weave = (FAN.weave / 360) * sinTurns(w.clock[0] / 60 * (0.35 + 0.2 * own(i, 1)) + own(i, 2)) * Math.min(1, gap / FAN.straight);
  const turn = weave - round; // turned left of straight in, it goes round one way; right, the other
  if (Math.abs(turn) < 1e-4) return null;
  const c = cosTurns(turn), s = sinTurns(turn), step = Math.min(d, FAN.look);
  const x = b.x[i] + ((dx * c - dy * s) / d) * step, y = b.y[i] + ((dx * s + dy * c) / d) * step;
  return clearWay(w, b.x[i], b.y[i], tx, ty) && clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}

/** Where body i edges to between two blows at its target at (tx, ty): round it, to its own place, once the pack has changed. null: it stays on it. */
export function fanEdge(w: World, i: number, tx: number, ty: number): [number, number] | null {
  const b = w.bodies;
  const dx = b.x[i] - tx, dy = b.y[i] - ty, turn = Math.max(-0.1, Math.min(0.1, toEdge[i])), c = cosTurns(turn), s = sinTurns(turn);
  const x = tx + dx * c - dy * s, y = ty + dx * s + dy * c;
  if (Math.abs(toEdge[i]) < FAN.settle / 360 || len(x - b.x[i], y - b.y[i]) < 0.3) return null; // nearer than 0.3 u it wouldn't walk (enemies.ts move)
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}

/** Which way body i faces on its way to `spot`: along its path while it is far off, at its target from FAN.eyes u. */
export const fanFace = (w: World, i: number, spot: [number, number], d: number): number | null =>
  (d > FAN.eyes ? atan2Turns(spot[1] - w.bodies.y[i], spot[0] - w.bodies.x[i]) : null);
