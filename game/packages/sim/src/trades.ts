/**
 * What enemies who cast do with CASTERS.trades on: each has one trade, and each trade asks something else of you.
 *
 *   FIRE     a wall of fire across the way you run: turn, blink over it, or put it out.
 *   COLD     a cloud of frost that creeps after you: it slows you, and hurts whoever stays in it. Lead it away.
 *   LIFE     mends the big ones, and the small ones only with no big one about. Go for him, or step into the beam, which is then yours.
 *   SHIELD   a wide pane that he carries before those who shoot. Get round it, or beat it down.
 *   BONES    a necromancer, whatever his element, calls the dead up where they fell. With him they all drop.
 *
 * Shamans and priests cast alike. A hit breaks off a cast, and what is laid stays; Arcane undoes it all, and a cloud and a pane go with
 * whoever made them. The casting itself (when, at whom, how long, what breaks it off) is casters.ts, the pane is enemy-magic.ts's, and the
 * calling is the rule of the rated fights (twists.ts). Who casts by a mode's own rules (EnemyRules.casts), and who can't be killed yet, has no trade.
 * why: design/2027-01-01-casters-in-new-combat
 */
import { ARCH, ARCHETYPES, ATTACK } from './archetypes';
import { CASTER, castSpec, nearestWizard, type CastNumbers } from './casters';
import { BODY, CASTERS, SURFACE, T } from './config';
import { EL } from './elements';
import { angleDiff, len } from './geom';
import { warm } from './guards';
import { applyHit } from './hit';
import { hitEvent, hitOpts, spellPayload } from './payload';
import { possessed } from './possess';
import { floorDisc, snuffFloor, surfAt } from './surfaces';
import { SPOT, SPOTS, callUp, callsBones, hasTwist, isDead, lay } from './twists';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { paneOf, segDist, walkOf } from './walls';
import { KIND, MAX_BODIES, MAX_SEATS, SURF, hopSafe, type World } from './world';

/** When each casts: s of warning, s until he is done with it, s of rest, how near a wizard or friend has to be, and how far off a wizard he keeps, u. */
const casts: Readonly<Record<number, CastNumbers>> = {
  [EL.fire]: { warns: 1, ends: 1.7, rests: 5, reach: 13, stands: 9 },
  [EL.cold]: { warns: 0.8, ends: 1.4, rests: 9, reach: 13, stands: 9 },
  [EL.life]: { warns: 0.4, ends: 8, rests: 1.4, reach: 13, stands: 10.5 },
  [EL.shield]: { warns: 0.4, ends: 1, rests: 2, reach: 16, stands: 10.5 },
};
export const TRADE = {
  casts,
  /** The wall: u ahead of where you will be as it lights, u from end to end, the radius of the bow it stands in, s it burns; the harm of going into it, in Fire runes, on top of the burning floor's, and s until it can do that again. */
  fire: { ahead: 3.2, long: 9, bow: 6, burns: 4.5, bites: 1, again: 1, points: 9, wide: 0.6 },
  /** The cloud: s it lasts, u/s it comes at, and with the wizard it is after inside it (so that they can walk out), its radius; how chilled it keeps you; s in it until it hurts, and how much, health a second. */
  cold: { lasts: 8, pace: 2.6, drifts: 1.3, r: 2.8, chill: 0.157, grace: 0.8, harm: 9 },
  /** The mender: how many times a wizard's beam of one rune; the health from which one who fights up close is big; the share of it below which he mends one. */
  life: { power: 1, big: 100, below: 0.95 },
  /**
   * The pane: how wide, u; how far before the middle of those it covers (`ahead`, and up to `most` to come within `behind` of a wizard), never nearer to a wizard than `off`; u/s and turns a second
   * it comes on at; its pool (HEX.pool is a shaman's); how far from him those he covers may be, and a wizard for it to come on; turns to either side of him, seen from the wizard, within which he covers; u before him he carries it.
   */
  shield: { wide: 7, ahead: 1.8, most: 4, behind: 5, off: 1.5, pace: 4, turns: 0.11, pool: 32, covers: 16, side: 0.17, held: 1.7 },
  /** u round a necromancer in which he calls, and in which the dead drop as he falls; the rest as TWIST.bones has it. */
  bones: { near: 30, calls: 2, rests: 4, lies: 2, climbs: 1.5, health: 0.5, most: 7 },
  /** Does somebody big of his stand near mender i? */
  someBig: (w: World, i: number): boolean => { const b = w.bodies; for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && foe(w, j) && isBig(b.arch[j]) && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < casts[EL.life].reach * 1.5) return true; return false; },
} as const;

/**
 * Per body: the way the wall he is laying bows (`way`, turns) and the one that burns (`lit`); ticks his cloud still has, and where it is; and as twists.ts has them, ticks of a necromancer's
 * call, the spot he calls plus one, and who he was a tick ago and where. Per seat: ticks in a cloud, and ticks until a wall can bite again. Per spot: what lies there, for how long, and of which archetype.
 */
export interface Trades {
  way: Float64Array; lit: Float64Array; cloud: Int32Array; fx: Float64Array; fy: Float64Array;
  t: Int32Array; of: Uint8Array; was: Uint8Array; px: Float64Array; py: Float64Array;
  stood: Int32Array; bit: Int32Array;
  kind: Uint8Array; st: Int32Array; what: Uint8Array; x: Float64Array; y: Float64Array;
}
export const newTrades = (): Trades => ({
  way: new Float64Array(MAX_BODIES), lit: new Float64Array(MAX_BODIES), cloud: new Int32Array(MAX_BODIES), fx: new Float64Array(MAX_BODIES), fy: new Float64Array(MAX_BODIES),
  t: new Int32Array(MAX_BODIES), of: new Uint8Array(MAX_BODIES), was: new Uint8Array(MAX_BODIES), px: new Float64Array(MAX_BODIES), py: new Float64Array(MAX_BODIES),
  stood: new Int32Array(MAX_SEATS), bit: new Int32Array(MAX_SEATS),
  kind: new Uint8Array(SPOTS), st: new Int32Array(SPOTS), what: new Uint8Array(SPOTS), x: new Float64Array(SPOTS), y: new Float64Array(SPOTS),
});

const foe = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const ownRules = (w: World, i: number): boolean => !!w.mode.enemies?.casts?.(w, i) || !!w.mode.spares?.(w, i);
export const isBig = (arch: number): boolean => ARCHETYPES[arch].hp >= TRADE.life.big && ARCHETYPES[arch].attack !== ATTACK.bolt && !ARCHETYPES[arch].passive;

/** Does enemy i cast his element by his trade? */
export const plies = (w: World, i: number): boolean => foe(w, i) && hasTrade(w, i);
/** The same of one who may have fallen just now, while what he cast still stands. */
export const hasTrade = (w: World, i: number): boolean => CASTERS.trades > 0 && !!w.trades && i >= MAX_SEATS && !!casts[w.magic!.el[i]] && w.bodies.arch[i] !== ARCH.necromancer && !ownRules(w, i);
/** Is calling up the dead enemy i's trade? */
export const raises = (w: World, i: number): boolean => CASTERS.trades > 0 && !!w.trades && i >= MAX_SEATS && foe(w, i) && w.bodies.arch[i] === ARCH.necromancer && !ownRules(w, i) && !hasTwist(w, 'bones');
/** Where the bones lie that i is calling up now, or null. */
export const callsNow = (w: World, i: number): [x: number, y: number] | null => { const c = w.trades?.of[i] && raises(w, i) ? callsBones(w, i, w.trades, TRADE.bones.calls) : null; return c && [c.x, c.y]; };

/** Slot i is somebody else's now: who had it has fallen, if nobody has seen to that yet. */
export function forgetTrade(w: World, i: number): void {
  const q = w.trades!;
  if (q.was[i]) fell(w, i, i);
  q.cloud[i] = q.t[i] = q.of[i] = q.was[i] = 0;
}

// ---- fire ----------------------------------------------------------------------------------------------------------------

/** Caster i picks where his wall goes up: across the way wizard t runs, or, as they stand, behind them as his friends see them. */
export function aimWall(w: World, i: number, t: number): void {
  const b = w.bodies, m = w.magic!, f = TRADE.fire, [wx, wy] = walkOf(w, t, casts[EL.fire].warns), v = len(wx, wy);
  let ux = wx, uy = wy;
  if (v < BODY.walkSpeed * BODY.pace * 0.2) {
    ux = b.x[t] - b.x[i]; uy = b.y[t] - b.y[i];
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) { const d = foe(w, j) ? len(b.x[t] - b.x[j], b.y[t] - b.y[j]) : 0; if (d > 1e-6 && d < 14) { ux += (b.x[t] - b.x[j]) / d; uy += (b.y[t] - b.y[j]) / d; } }
  }
  const d = len(ux, uy);
  if (d < 1e-6) { ux = 1; uy = 0; } else { ux /= d; uy /= d; }
  m.cx[i] = b.x[t] + wx + ux * f.ahead; m.cy[i] = b.y[t] + wy + uy * f.ahead;
  w.trades!.way[i] = atan2Turns(uy, ux);
}
/** The points a wall is laid at, from end to end, round its middle (x, y). */
function wallAtPoints(x: number, y: number, way: number): [number, number][] {
  const f = TRADE.fire, ox = x - cosTurns(way) * f.bow, oy = y - sinTurns(way) * f.bow;
  return Array.from({ length: f.points }, (_, k): [number, number] => { const a = way + ((k / (f.points - 1) - 0.5) * f.long) / (f.bow * 2 * Math.PI); return [ox + cosTurns(a) * f.bow, oy + sinTurns(a) * f.bow]; });
}
/** The wall caster i is about to lay, for who draws it: its points, or null. */
export const wallDrawn = (w: World, i: number): [number, number][] | null => (w.magic?.cast[i] && w.magic.el[i] === EL.fire && plies(w, i) ? wallAtPoints(w.magic.cx[i], w.magic.cy[i], w.trades!.way[i]) : null);
/** It lights: the floor burns as by anybody's Fire, and so goes out by the same. */
export function layWall(w: World, i: number): void {
  const m = w.magic!, q = w.trades!, f = TRADE.fire;
  q.lit[i] = q.way[i];
  for (const [x, y] of wallAtPoints(m.cx[i], m.cy[i], q.way[i])) floorDisc(w, x, y, f.wide, EL.fire, f.burns / SURFACE.fire, 1, i);
}
/** Does enemy i stand in a wall that one of his own laid? It doesn't burn them, also once he has fallen. (By where it was laid: a wizard's fire on the same spot spares them as long.) */
export function inOwnWall(w: World, i: number): boolean {
  if (CASTERS.trades <= 0 || !w.trades || !w.magic || i < MAX_SEATS || w.bodies.kind[i] !== KIND.enemy) return false;
  const b = w.bodies, m = w.magic;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (m.laid[j] > 0 && m.el[j] === EL.fire && !ownRules(w, j) && wallAtPoints(m.lx[j], m.ly[j], w.trades.lit[j]).some(([x, y]) => len(b.x[i] - x, b.y[i] - y) < TRADE.fire.wide + 0.5)) return true;
  return false;
}
/** Would one with a trade walk into fire, going along (ux, uy)? He waits before it, or steps out of it. */
export const shunsFire = (w: World, i: number, ux: number, uy: number): boolean => CASTERS.trades > 0 && (plies(w, i) || raises(w, i)) && surfAt(w, w.bodies.x[i], w.bodies.y[i]) !== SURF.fire && surfAt(w, w.bodies.x[i] + ux * 0.8, w.bodies.y[i] + uy * 0.8) === SURF.fire;
/** Caster i has been undone: his wall goes out, his cloud is gone. */
export function snuffWall(w: World, i: number): void {
  const m = w.magic!, q = w.trades!;
  if (m.laid[i] > 0) for (const [x, y] of wallAtPoints(m.lx[i], m.ly[i], q.lit[i])) snuffFloor(w, x, y, TRADE.fire.wide + 0.3);
  q.cloud[i] = 0;
}

// ---- frost ---------------------------------------------------------------------------------------------------------------

/** The cloud leaves caster i. */
export function startCloud(w: World, i: number): void { const q = w.trades!; q.cloud[i] = T(TRADE.cold.lasts); q.fx[i] = w.bodies.x[i]; q.fy[i] = w.bodies.y[i]; }
/** Caster i's cloud: where it is, and s it has left; null without one. */
export const cloudOf = (w: World, i: number): { x: number; y: number; left: number } | null => (w.trades?.cloud[i] && foe(w, i) ? { x: w.trades.fx[i], y: w.trades.fy[i], left: w.trades.cloud[i] / 60 } : null);

/** What the walls and the clouds do to wizard s. */
function meets(w: World, s: number): void {
  const b = w.bodies, m = w.magic!, q = w.trades!, c = TRADE.cold, f = TRADE.fire;
  if (q.bit[s] > 0) q.bit[s]--;
  if (b.kind[s] !== KIND.wizard || b.hp[s] <= 0 || b.downed[s] || possessed(w, s) || hopSafe(w, s) || w.mode.unhurt?.(w, s)) { q.stood[s] = 0; return; }
  let cold = -1, near: number = c.r, fire = -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (q.cloud[i]) { const d = len(b.x[s] - q.fx[i], b.y[s] - q.fy[i]); if (d < near) { near = d; cold = i; } }
    if (!q.bit[s] && m.laid[i] > 0 && foe(w, i) && plies(w, i) && surfAt(w, b.x[s], b.y[s]) === SURF.fire && wallAtPoints(m.lx[i], m.ly[i], q.lit[i]).some(([x, y]) => len(b.x[s] - x, b.y[s] - y) < f.wide + 0.3)) fire = i;
  }
  if (fire >= 0) { const p = spellPayload(castSpec(EL.fire)); q.bit[s] = T(f.again); hitEvent(w, s, applyHit(w, s, p.counts, p.at, hitOpts(p, fire, f.bites)), EL.fire, fire); }
  if (cold < 0) { q.stood[s] = 0; return; }
  if (!warm(w, s)) b.chill[s] = Math.max(b.chill[s], c.chill);
  if (++q.stood[s] <= T(c.grace)) return;
  const p = spellPayload(castSpec(EL.cold)), chill = b.chill[s], wet = b.wet[s];
  // (the harm alone: with its chill it would hold whoever it has, and freeze the soaked)
  b.wet[s] = 0;
  const dealt = applyHit(w, s, p.counts, p.at, hitOpts(p, cold, c.harm / 5 / 60, 0, 0, 0));
  b.chill[s] = chill; b.wet[s] = wet;
  if (q.stood[s] % 20 === 0) hitEvent(w, s, dealt * 20, EL.cold, cold);
}

// ---- glass ---------------------------------------------------------------------------------------------------------------

function setGlass(w: World, k: number, x: number, y: number, f: number): void {
  const wl = w.walls, h = TRADE.shield.wide / 2, dx = cosTurns(f) * h, dy = sinTurns(f) * h;
  wl.x1[k] = x - dy; wl.y1[k] = y + dx; wl.x2[k] = x + dy; wl.y2[k] = y - dx;
}
/** Does archer j stand behind a pane that a caster by this trade walks before his own? Then it stays there, and surrounds nobody. */
export function glassed(w: World, j: number): boolean {
  if (CASTERS.trades <= 0 || !w.trades) return false;
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.magic!.el[i] === EL.shield && plies(w, i) && paneOf(w, i) >= 0 && len(b.x[i] - b.x[j], b.y[i] - b.y[j]) <= TRADE.shield.covers) return true;
  return false;
}
/**
 * Where caster i's pane belongs, and which way it looks: before those of his who shoot, else before all of them, else before himself, towards the nearest wizard. He covers only who is on his side
 * of that wizard: the middle of archers who stand all round would be the wizard. Null with no wizard near.
 */
function glassSpot(w: World, i: number): [x: number, y: number, face: number, s: number] | null {
  const b = w.bodies, g = TRADE.shield, [s, off] = nearestWizard(w, i);
  if (s < 0 || off > g.covers) return null;
  const mine = atan2Turns(b.y[i] - b.y[s], b.x[i] - b.x[s]);
  let n = 0, x = 0, y = 0, all = 0, ax = 0, ay = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    const a = ARCHETYPES[b.arch[j]];
    if (j === i || !foe(w, j) || a.passive || !a.speed || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > g.covers || Math.abs(angleDiff(atan2Turns(b.y[j] - b.y[s], b.x[j] - b.x[s]), mine)) > g.side) continue;
    all++; ax += b.x[j]; ay += b.y[j];
    if (a.attack === ATTACK.bolt) { n++; x += b.x[j]; y += b.y[j]; }
  }
  if (!all) { all = 1; ax = b.x[i]; ay = b.y[i]; }
  if (!n) { n = all; x = ax; y = ay; }
  x /= n; y /= n;
  const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy) || 1, far = Math.min(Math.max(g.ahead, Math.min(g.most, d - g.behind)), d - g.off);
  return [x + (dx / d) * far, y + (dy / d) * far, d > 1e-6 ? atan2Turns(dy, dx) : 0, s];
}
/** The pane that caster i has just raised is one of his trade: wide, and harder to beat down. */
export function widenGlass(w: World, i: number): void {
  const wl = w.walls, k = paneOf(w, i), x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
  wl.hp[k] = wl.maxHp[k] = TRADE.shield.pool;
  setGlass(w, k, x, y, atan2Turns(wl.x2[k] - wl.x1[k], wl.y1[k] - wl.y2[k]));
}
/** Where caster i walks to with his pane, so that it stands where it belongs (glassSpot); back to it where a wizard holds it up; undefined with nobody near to cover them from. */
export function carryTo(w: World, i: number): [number, number] | undefined {
  const b = w.bodies, wl = w.walls, g = TRADE.shield, k = paneOf(w, i), x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
  if (len(x - b.x[i], y - b.y[i]) > g.held + 0.6) { const f = atan2Turns(wl.x2[k] - wl.x1[k], wl.y1[k] - wl.y2[k]); return [x - cosTurns(f) * g.held, y - sinTurns(f) * g.held]; }
  const to = glassSpot(w, i);
  return to ? [to[0] - cosTurns(to[2]) * g.held, to[1] - sinTurns(to[2]) * g.held] : undefined;
}
/** Caster i carries his pane before him, towards the nearest wizard: it goes where he walks, turns slowly, and never comes nearer than 1 u to a wizard. */
export function carryGlass(w: World, i: number): void {
  const wl = w.walls, b = w.bodies, g = TRADE.shield, k = paneOf(w, i), [t, off] = nearestWizard(w, i);
  const x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2, was = atan2Turns(wl.x2[k] - wl.x1[k], wl.y1[k] - wl.y2[k]), old = [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] as const;
  const f = was + (t >= 0 && off <= g.covers * 1.5 ? Math.max(-g.turns / 60, Math.min(g.turns / 60, angleDiff(atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]), was))) : 0);
  // (thrown away from it, he has it with him again in a moment)
  const dx = b.x[i] + cosTurns(f) * g.held - x, dy = b.y[i] + sinTurns(f) * g.held - y, d = len(dx, dy), by = d > 1e-6 ? Math.min(1, (g.pace * BODY.pace) / 60 / d) : 0;
  setGlass(w, k, x + dx * by, y + dy * by, f);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const [now] = segDist(b.x[s], b.y[s], wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (now < Math.min(1, segDist(b.x[s], b.y[s], ...old)[0])) { [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] = old; return; }
  }
}

// ---- bones ---------------------------------------------------------------------------------------------------------------

/** Necromancer i stops calling; the next is `rest` s off. */
export function breakCall(w: World, i: number, rest: number): void { const q = w.trades!; if (q.of[i]) { q.of[i] = 0; q.t[i] = -T(rest); } }
/** Has (x, y) a necromancer near who calls up the dead? */
function called(w: World, x: number, y: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] === ARCH.necromancer && raises(w, i) && len(b.x[i] - x, b.y[i] - y) <= TRADE.bones.near) return true;
  return false;
}
/** Who had slot i is gone. One of the dead leaves bones; with the last necromancer near them the dead drop. `but`: nobody of this slot. */
function fell(w: World, i: number, but = -1): void {
  const q = w.trades!, b = w.bodies, x = q.px[i], y = q.py[i];
  if (CASTERS.trades <= 0 || hasTwist(w, 'bones')) return;
  if (isDead(q.was[i]) && called(w, x, y)) lay(w, SPOT.bones, x, y, q.was[i], q);
  if (q.was[i] !== ARCH.necromancer) return;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== but && foe(w, j) && isDead(b.arch[j]) && !ownRules(w, j) && len(b.x[j] - x, b.y[j] - y) <= TRADE.bones.near && !called(w, b.x[j], b.y[j])) b.hp[j] = 0;
}

/** Once a tick, after the casters. */
export function tickTrades(w: World): void {
  const q = w.trades!, b = w.bodies, on = CASTERS.trades > 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    const here = foe(w, i);
    if (!here && w.magic!.laid[i] > 0) w.magic!.laid[i]--; // (his wall burns on without him)
    if (q.was[i] && !here) fell(w, i);
    q.was[i] = on && here && (isDead(b.arch[i]) || raises(w, i)) ? b.arch[i] : 0; q.px[i] = b.x[i]; q.py[i] = b.y[i];
    if (!q.cloud[i]) continue;
    if (!plies(w, i)) { q.cloud[i] = 0; continue; }
    q.cloud[i]--;
    const s = nearestTo(w, q.fx[i], q.fy[i]);
    if (s < 0) continue;
    const dx = b.x[s] - q.fx[i], dy = b.y[s] - q.fy[i], d = len(dx, dy), by = d > 1e-6 ? Math.min(1, ((d < TRADE.cold.r ? TRADE.cold.drifts : TRADE.cold.pace) * BODY.pace) / 60 / d) : 0;
    q.fx[i] += dx * by; q.fy[i] += dy * by;
  }
  if (!on) { q.kind.fill(0); q.of.fill(0); return; }
  for (let s = 0; s < MAX_SEATS; s++) meets(w, s);
  for (let k = 0; k < SPOTS; k++) if (q.kind[k]) { q.st[k]++; if (!called(w, q.x[k], q.y[k])) q.kind[k] = SPOT.none; }
  // (a hit breaks off a call as it does any cast: m.was is his health as it began)
  const m = w.magic!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (raises(w, i)) { if (!q.of[i]) m.was[i] = b.hp[i]; else if (b.hp[i] < m.was[i] - CASTER.hurt) breakCall(w, i, CASTER.breaks); }
  callUp(w, q, TRADE.bones.near, (i) => raises(w, i), TRADE.bones);
}
/** The nearest wizard on their feet to (x, y), or -1. */
function nearestTo(w: World, x: number, y: number): number {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) { const d = b.kind[s] === KIND.wizard && b.hp[s] > 0 && !b.downed[s] ? len(b.x[s] - x, b.y[s] - y) : Infinity; if (d < bd) { bd = d; best = s; } }
  return best;
}
