/**
 * How a mass of small ones surrounds one wizard, as a trial (HUNT.block): a ring first, and then in from all sides at once.
 * The nearest HUNT.block are the front rank, spread evenly over the ways that are open to the wizard (rock shuts the others by itself). Those
 * who stand between the wizard and their place already come at them; those who have to go round run there first, in an arc HUNT.wide u off,
 * until no opening is wider than HUNT.shut. At a wizard who stands, FAN.fit of them go in at once. The others are the second rank, all
 * round HUNT.back u off.
 * Each makes for where it will be at its place soonest, with the wizard going on as they do now, circling if they circle; but never away
 * from a wizard who walks, or a turn towards them would send them all running (why: design/2027-01-02-who-surrounds-never-turns-away).
 * Worked out afresh each tick from where the bodies stand and how they move, so it adds nothing to a world's state.
 * why: design/2027-01-01-goblins-who-surround-you
 */
import { ARCHETYPES } from './archetypes';
import { BODY, FAN, HUNT } from './config';
import { len } from './geom';
import { runOf } from './hunt';
import { clearWay } from './nav';
import { cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { MAX_BODIES, MAX_SEATS, type World } from './world';

/** Each body's part (0: it goes straight in, 1: front rank, 2: second rank, 3: one who charges, at its place), and the spot it runs to. */
const meets = new Uint8Array(MAX_BODIES), meetX = new Float64Array(MAX_BODIES), meetY = new Float64Array(MAX_BODIES);
/** The wizard each was given its work for: one who goes for another since then (enemies.ts picks after planFan) has none this tick. */
const whose = new Int32Array(MAX_BODIES);
/** How finely they look ahead, s. */
const STEP = 0.25, MOST = 24;
/** Who is nearer than this to the wizard goes for them, u. */
const CLOSE = 2;
/** How far round the wizard one has to go to be a horn (turns), and the most of it it makes for at once. */
const HORN = 0.06, TURN = 0.17;
/** Where the wizard is after each step, from where they are, if they go on as they do. */
const goX = new Float64Array(MOST + 1), goY = new Float64Array(MOST + 1);

export function clearRoles(): void { meets.fill(0); }

/** Do those round body t who have no room share out what else there is to do? */
export const sharesOut = (w: World, t: number): boolean => HUNT.block > 0 && !!w.mode.hunts && t < MAX_SEATS;

/** Is body i one of those who charge down a marked line, who come at a walking wizard from places apart from each other? */
export const standsOff = (w: World, i: number): boolean => { const c = ARCHETYPES[w.bodies.arch[i]].charge; return HUNT.big > 0 && !!c && !c.leaps && !c.thorns; };

/** Is wizard t on the move? */
export const walks = (w: World, t: number): boolean => len(w.bodies.vx[t], w.bodies.vy[t]) >= BODY.walkSpeed * 0.4;

/** Works out how wizard t goes on: round the middle of `pack` as they do now, or straight on if they leave it; who stands could set off. */
function foresee(w: World, t: number, pack: readonly number[]): number {
  const b = w.bodies, n = Math.max(1, Math.min(MOST, Math.floor(HUNT.soon / STEP)));
  if (!walks(w, t)) { for (let k = 1; k <= n; k++) { goX[k] = BODY.walkSpeed * k * STEP; goY[k] = 0; } return n; }
  let mx = 0, my = 0;
  for (const i of pack) { mx += b.x[i] / pack.length; my += b.y[i] / pack.length; }
  const dx = b.x[t] - mx, dy = b.y[t] - my, vx = b.vx[t], vy = b.vy[t], round = (dx * vy - dy * vx) / Math.max(4, dx * dx + dy * dy) / (4 * Math.PI);
  for (let k = 1; k <= n; k++) {
    const s = k * STEP, half = Math.max(-0.25, Math.min(0.25, s * round)), sin = sinTurns(half), short = Math.abs(half) < 1e-4 ? 1 : sin / (half * 2 * Math.PI), c = cosTurns(half) * short, q = sin * short;
    goX[k] = (vx * c - vy * q) * s; goY[k] = (vy * c + vx * q) * s;
  }
  return n;
}

/** Sends body i to where it would be (rx, ry) from wizard t, as soon as it can be, in `n` steps at most. */
function send(w: World, i: number, t: number, rx: number, ry: number, n: number, rank: number): void {
  const b = w.bodies, ox = b.x[i] - b.x[t], oy = b.y[i] - b.y[t], run = runOf(w, i) * HUNT.sprint * STEP, v = len(b.vx[t], b.vy[t]);
  let k = 1;
  if (walks(w, t)) { while (k < n && len(goX[k] + rx - ox, goY[k] + ry - oy) > run * k) k++; } else k = 0;
  let gx = goX[k] + rx - ox, gy = goY[k] + ry - oy;
  if (k) { // who is ahead of the wizard gives no ground: it only steps across their way, and waits
    const hx = b.vx[t] / v, hy = b.vy[t] / v, on = gx * hx + gy * hy;
    if (on > 0 && ox * hx + oy * hy > 0.5 * len(ox, oy)) { gx -= hx * on; gy -= hy * on; }
    // nobody runs off from a wizard who walks: it comes round them as near as it is, and one of the first rank they outrun goes straight for them
    const d = len(ox, oy) || 1, off = (gx * ox + gy * oy) / d;
    if (off > 0) { if (rank === 1 && run < v * STEP) { gx = -ox; gy = -oy; } else { gx -= (ox / d) * off; gy -= (oy / d) * off; } }
  }
  meets[i] = rank; whose[i] = t; meetX[i] = b.x[i] + gx; meetY[i] = b.y[i] + gy;
}

/**
 * Gives everyone in `pack`, who are after wizard t, their part. `toGo`: how far round t each would have to go for the ones in the front
 * rank to stand evenly all round. `front`: how many of the pack, nearest first, are the front rank; the others are the second.
 * `gap`: the widest opening between those of the front rank, turns. Who goes straight in stays in the pack.
 */
export function surround(w: World, t: number, pack: number[], front: number, gap: number, toGo: Float64Array): void {
  const b = w.bodies, n = foresee(w, t, pack), moves = walks(w, t), open = Math.max(0, Math.min(1, (gap - HUNT.shut) / 0.2));
  let inside = 0;
  workAdd('roles places', pack.length);
  for (let q = 0; q < pack.length; q++) {
    const i = pack[q], ox = b.x[i] - b.x[t], oy = b.y[i] - b.y[t], d = len(ox, oy) || 1, turn = Math.max(-TURN, Math.min(TURN, toGo[i])), c = cosTurns(turn), sn = sinTurns(turn);
    let r = HUNT.back + (q % 3) * 0.8; // the second rank: out of reach of a blast
    if (q < front) {
      const horn = Math.abs(toGo[i]) > HORN;
      if (d < CLOSE || (!horn && !moves && inside < (FAN.fit || pack.length))) { inside++; continue; }
      r = moves ? (horn ? Math.min(d, HUNT.wide) * open : 0) : HUNT.wide;
    }
    send(w, i, t, ((ox * c - oy * sn) / d) * r, ((ox * sn + oy * c) / d) * r, n, q < front ? 1 : 2);
  }
}

/** Sends those who charge to their places round wizard t, HUNT.big u off; at one who stands they come straight in, and charge on their way. `toGo` as for surround. */
export function standOff(w: World, t: number, big: readonly number[], toGo: Float64Array): void {
  if (!walks(w, t)) return;
  const b = w.bodies, n = foresee(w, t, big);
  workAdd('roles places', big.length);
  for (const i of big) {
    const ox = b.x[i] - b.x[t], oy = b.y[i] - b.y[t], d = len(ox, oy) || 1, turn = Math.max(-TURN, Math.min(TURN, toGo[i])), c = cosTurns(turn), s = sinTurns(turn);
    send(w, i, t, ((ox * c - oy * s) / d) * HUNT.big, ((ox * s + oy * c) / d) * HUNT.big, n, 3);
  }
}

/** Does body i run to a place round wizard t? */
export const cutsOff = (i: number, t: number): boolean => meets[i] > 0 && whose[i] === t;
/** Where body i runs to take its place round wizard t, or to get round what stands before that; null: it has none, or its way there is shut. */
export function blockSpot(w: World, i: number, t: number): [number, number] | null {
  const b = w.bodies;
  if (!cutsOff(i, t)) return null;
  const x = b.x[i], y = b.y[i], dx = meetX[i] - x, dy = meetY[i] - y, d = len(dx, dy);
  if (clearWay(w, x, y, meetX[i], meetY[i])) return [meetX[i], meetY[i]];
  // round what stands there: the least turn off its way that is free for some steps
  const on = Math.min(d, ROUND_BY), tries = clearWay(w, x, y, b.x[t], b.y[t]) ? TURNS.length : 4; // (behind something long: round that first, the way everybody goes)
  for (let k = 0; k < tries; k++) { const turn = TURNS[k], c = cosTurns(turn), s = sinTurns(turn), px = x + ((dx * c - dy * s) / d) * on, py = y + ((dx * s + dy * c) / d) * on; if (clearWay(w, x, y, px, py)) return [px, py]; }
  return null;
}
/** Turns off its way that one tries to get round something, and for how far each has to be free, u. */
const TURNS = [0.06, -0.06, 0.12, -0.12, 0.18, -0.18, 0.25, -0.25, 0.31, -0.31], ROUND_BY = 2.5;

// Which ways out of a wizard are open: the ring is spread over those, since rock shuts the others by itself.
const RAYS = 24, SHUT = 0.15;
/** How much of what is open lies before each ray, as a share of all of it. */
const opens = new Float64Array(RAYS + 1);
/** Looks which ways out of wizard t are open for HUNT.wide u. */
export function lookRound(w: World, t: number): void {
  const b = w.bodies, x = b.x[t], y = b.y[t];
  let sum = 0;
  for (let k = 0; k < RAYS; k++) { opens[k] = sum; const a = (k + 0.5) / RAYS; sum += clearWay(w, x, y, x + cosTurns(a) * HUNT.wide, y + sinTurns(a) * HUNT.wide) ? 1 : SHUT; }
  for (let k = 0; k < RAYS; k++) opens[k] /= sum;
  opens[RAYS] = 1;
  workAdd('roles sight', RAYS);
}
const wrap = (a: number): number => a - Math.floor(a);
/** The share of what is open that lies between direction 0 and direction `a` (turns). */
export function openTo(a: number): number { const at = wrap(a) * RAYS, k = Math.min(RAYS - 1, Math.floor(at)); return opens[k] + (opens[k + 1] - opens[k]) * (at - k); }
/** The direction (turns) before which `share` of what is open lies. */
export function wayAt(share: number): number { const s = wrap(share); let k = 0; while (k < RAYS - 1 && opens[k + 1] <= s) k++; return (k + (s - opens[k]) / (opens[k + 1] - opens[k])) / RAYS; }

/** How much sooner than in reach body i lifts its weapon at wizard t, who walks into its way, u: as far as they come while it does. */
export function awaits(w: World, i: number, t: number, windup: number): number {
  if (!cutsOff(i, t)) return 0;
  const b = w.bodies, dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t];
  return Math.max(0, (b.vx[t] * dx + b.vy[t] * dy) / (len(dx, dy) || 1)) * windup * 0.8;
}

/** Body i's part, for a picture of it (tools/chase): 0 goes straight in, 1 is of the front rank, 2 of the second, 3 is one who charges, at its place. */
export const rankOf = (i: number): number => meets[i];
