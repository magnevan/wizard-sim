/**
 * How a mass of small ones shares the work at one wizard, as a trial (HUNT.block): together they cover every way out.
 * The ways are WAYS: on as the wizard walks now, and turned off that by more and more to either side, to straight back. Each way goes to who
 * can be on it soonest, in that order, and that one makes for the nearest spot on it where it would be before the wizard. As they come nearer so do
 * the spots, and the net closes. Who is at the wizard already, and the nearest who have no way to cover (fan.ts: FAN.fit), go straight for them.
 * The rest make a second net HUNT.apiece s further out, and so on; who can't be anywhere in time hangs back.
 * Worked out afresh each tick from where the bodies stand and how they move, so it adds nothing to a world's state.
 * why: design/2027-01-01-chase-cut-off-hold-back
 */
import { BODY, FAN, HUNT } from './config';
import { len } from './geom';
import { runOf } from './hunt';
import { clearWay } from './nav';
import { cosTurns, sinTurns } from './trig';
import { MAX_BODIES, MAX_SEATS, type World } from './world';

/** Seconds until each body is where it stands in its wizard's way (0: it isn't cutting them off), and that spot. */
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

/** Is wizard t on the move? */
export const walks = (w: World, t: number): boolean => len(w.bodies.vx[t], w.bodies.vy[t]) >= BODY.walkSpeed * 0.4;

/** Works out how wizard t goes on: round the middle of `pack` as they do now, or straight on if they leave it; who stands could set off. */
function foresee(w: World, t: number, pack: readonly number[]): number {
  const b = w.bodies, n = Math.min(MOST, Math.floor(HUNT.soon / STEP));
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
  for (let q = 0; q < pack.length; q++) {
    const i = pack[q], ox = b.x[i] - b.x[t], oy = b.y[i] - b.y[t], d = len(ox, oy) || 1, turn = Math.max(-TURN, Math.min(TURN, toGo[i])), c = cosTurns(turn), sn = sinTurns(turn);
    let r = HUNT.back + (q % 3) * 0.8; // the second rank: out of reach of a blast
    if (q < front) {
      const horn = Math.abs(toGo[i]) > HORN;
      if (d < CLOSE || (!horn && !moves && inside < FAN.fit)) { inside++; continue; }
      r = moves ? (horn ? Math.min(d, HUNT.wide) * open : 0) : HUNT.wide;
    }
    send(w, i, t, ((ox * c - oy * sn) / d) * r, ((ox * sn + oy * c) / d) * r, n, q < front ? 1 : 2);
  }
}

/** Does body i run to get in wizard t's way? */
export const cutsOff = (i: number, t: number): boolean => meets[i] > 0 && whose[i] === t;
/** Where body i runs to get in the way of wizard t; null: it doesn't, or its way there is shut. */
export function blockSpot(w: World, i: number, t: number): [number, number] | null {
  const b = w.bodies;
  return cutsOff(i, t) && clearWay(w, b.x[i], b.y[i], meetX[i], meetY[i]) ? [meetX[i], meetY[i]] : null;
}

/** How much sooner than in reach body i lifts its weapon at wizard t, who walks into its way, u: as far as they come while it does. */
export function awaits(w: World, i: number, t: number, windup: number): number {
  if (!cutsOff(i, t)) return 0;
  const b = w.bodies, dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t];
  return Math.max(0, (b.vx[t] * dx + b.vy[t] * dy) / (len(dx, dy) || 1)) * windup * 0.8;
}

/** Body i's part, for a picture of it (tools/chase): 0 goes straight in, 1 is of the front rank, 2 of the second. */
export const rankOf = (i: number): number => meets[i];
