/**
 * How a mass of small ones shares the work at one wizard, as a trial (HUNT.block). Each asks what it can do that the others don't:
 * get in the way, if it can be where a walking wizard will be before they are (HUNT.block at most, whoever is there soonest, abreast
 * across the way); else go for them, if there is room (the nearest FAN.fit, fan.ts); else hang back, spread out and beyond a blast, until
 * there is room or a chance. Who gets in the way makes for where the two would meet soonest. That spot comes nearer as they close in,
 * so it ends up coming at the wizard instead of running on ahead of them.
 * Worked out afresh each tick from where the bodies stand and how they move, so it adds nothing to a world's state.
 * why: design/2027-01-01-chase-cut-off-hold-back
 */
import { BODY, HUNT } from './config';
import { len } from './geom';
import { runOf } from './hunt';
import { clearWay } from './nav';
import { cosTurns, sinTurns } from './trig';
import { walkOf } from './walls';
import { MAX_BODIES, MAX_SEATS, type World } from './world';

/** Seconds until each body meets its wizard (0: it isn't cutting them off), and how far beside that spot its own place is, u. */
const meets = new Float64Array(MAX_BODIES), meetX = new Float64Array(MAX_BODIES), meetY = new Float64Array(MAX_BODIES), beside = new Float64Array(MAX_BODIES);
const back = new Uint8Array(MAX_BODIES);
/** The wizard each was given its work for: one who goes for another since then (enemies.ts picks after planFan) has none this tick. */
const whose = new Int32Array(MAX_BODIES);
/** u between two who stand in the way, and from how far off they let go of that and come straight in. */
const ABREAST = 1.6, STRAIGHT = 1.5;
/** How finely they look ahead, s. */
const STEP = 0.2;
/** Who is nearer than this to the wizard goes for them, u. */
const CLOSE = 2.5;
const cut: number[] = [], late = new Float64Array(MAX_BODIES);
/** What having to turn round for it counts for, s. */
const SWAP = 0.7;

export function clearRoles(): void { meets.fill(0); back.fill(0); }

/** Do those round body t who have no room share out what else there is to do? */
export const sharesOut = (w: World, t: number): boolean => HUNT.block > 0 && !!w.mode.hunts && t < MAX_SEATS;

/** Is wizard t on the move? */
export const walks = (w: World, t: number): boolean => len(w.bodies.vx[t], w.bodies.vy[t]) >= BODY.walkSpeed * 0.4;

/** The middle of the small ones after the wizard at hand. They expect them to go on round that as they do now, or straight on if they leave it. */
let midX = 0, midY = 0;
/** The bow that wizard t walks in `s` seconds: how far its chord turns off their way now, and how much shorter it is. */
function bow(w: World, t: number, s: number): [cos: number, sin: number] {
  const b = w.bodies, dx = b.x[t] - midX, dy = b.y[t] - midY;
  const half = Math.max(-0.25, Math.min(0.25, (s * (dx * b.vy[t] - dy * b.vx[t])) / Math.max(4, dx * dx + dy * dy) / (4 * Math.PI))), sin = sinTurns(half), short = Math.abs(half) < 1e-4 ? 1 : sin / (half * 2 * Math.PI);
  return [cosTurns(half) * short, sin * short];
}

/** The soonest body i, at its run, can be where wizard t is by then, s; Infinity: not within HUNT.soon. */
function soonest(w: World, i: number, t: number): number {
  const b = w.bodies, run = runOf(w, i), dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], vx = b.vx[t], vy = b.vy[t];
  for (let s = STEP; s <= HUNT.soon; s += STEP) {
    const [c, n] = bow(w, t, s);
    if (len(dx + (vx * c - vy * n) * s, dy + (vy * c + vx * n) * s) <= run * s) return s;
  }
  return Infinity;
}

/** Takes those out of `pack`, who are after wizard t, who run to get in the way: whoever gets there soonest, but for who is at the wizard already. */
export function takeCutters(w: World, t: number, pack: number[]): void {
  const b = w.bodies;
  midX = midY = 0; cut.length = 0;
  for (const i of pack) { midX += b.x[i] / pack.length; midY += b.y[i] / pack.length; }
  for (const i of pack) {
    const ox = b.x[i] - b.x[t], oy = b.y[i] - b.y[t], o = len(ox, oy);
    if (o < CLOSE || ox * b.vx[t] + oy * b.vy[t] < -0.7 * o * len(b.vx[t], b.vy[t])) continue; // (at their heels it only chases)
    const s = soonest(w, i, t); if (s === Infinity) continue;
    // (one who already runs that way comes before one who would have to turn, so that they don't swap about)
    const [c, n] = bow(w, t, s), dx = b.x[t] - b.x[i] + (b.vx[t] * c - b.vy[t] * n) * s, dy = b.y[t] - b.y[i] + (b.vy[t] * c + b.vx[t] * n) * s;
    late[i] = s + (dx * b.vx[i] + dy * b.vy[i] > 0.7 * len(dx, dy) * runOf(w, i) ? 0 : SWAP);
    if (late[i] <= HUNT.soon) { meets[i] = s; whose[i] = t; cut.push(i); }
  }
  cut.sort((i, j) => late[i] - late[j] || i - j);
  while (cut.length > HUNT.block) meets[cut.pop()!] = 0;
  // abreast across the way, in the order they stand in, so that nobody crosses anybody
  const side = (i: number): number => (b.y[i] - b.y[t]) * b.vx[t] - (b.x[i] - b.x[t]) * b.vy[t];
  cut.sort((i, j) => side(i) - side(j) || i - j);
  for (let k = 0; k < cut.length; k++) {
    const i = cut[k], [x, y] = walkOf(w, t, meets[i], bow(w, t, meets[i]));
    meetX[i] = b.x[t] + x; meetY[i] = b.y[t] + y; beside[i] = (k - (cut.length - 1) / 2) * ABREAST;
    pack.splice(pack.indexOf(i), 1);
  }
}
/** Gives `rest` the work of hanging back from wizard t. */
export function holdBack(t: number, rest: readonly number[]): void { for (const i of rest) { back[i] = 1; whose[i] = t; } }

/** Does body i run to get in wizard t's way? */
export const cutsOff = (i: number, t: number): boolean => meets[i] > 0 && whose[i] === t;
/** Does body i hang back from wizard t? */
export const hangsBack = (i: number, t: number): boolean => back[i] === 1 && whose[i] === t;

/** Where body i runs to get in the way of wizard t, `gap` u off; null: it doesn't, or its way there is shut. */
export function blockSpot(w: World, i: number, t: number, gap: number): [number, number] | null {
  if (!cutsOff(i, t)) return null;
  const b = w.bodies, v = len(b.vx[t], b.vy[t]), off = (beside[i] * Math.max(0, Math.min(1, (gap - STRAIGHT) / 2))) / v;
  const x = meetX[i] - b.vy[t] * off, y = meetY[i] + b.vx[t] * off;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}
