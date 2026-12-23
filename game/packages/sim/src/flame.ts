/**
 * The ward line's fight in grey (`#flame`), to ask one thing: is your own glass the easy way to cross open ground under
 * volleys, and then to guard a fire? A throwaway test room: nothing else reads it, and taking it out is this file, its
 * room and its rows in the tables.
 *
 *   WELL  the academy's glass stands closed from the east edge to the first pylon. Under that pylon is the small well
 *         that feeds the next stretch, with goblins at it. Clear them, X steadies it, and Shield is the party's.
 *   CART  the glass runs west and stops short: a log cart fills the only causeway over the ditch outside the line.
 *         Archers on the ditch's far bank loose together over the whole open stretch, again and again, until a wizard is
 *         at the cart. Once it burns, goblins come over the causeway to stamp the fire out.
 *   DONE  the cart is ash and the glass is closed. X starts over.
 *
 * The cart is a few passive bodies that only Fire touches (ARCH.heap), so every spell that carries Fire lights or feeds
 * it. What has burned stays burned. All of it lives in w.flame and runs inside step().
 * why: code/2026-12-22-flame-grey, code/2026-12-22-flame-volleys
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { DAMAGE, STRUCT, T } from './config';
import { hitEvent } from './payload';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { HIT_KIND, applyHit, setHitKind } from './hit';
import type { PlayerInput } from './input';
import { BTN } from './input';
import { getUp } from './rally';
import { allDown, forgetFalls, risesAlone, tickSink } from './sink';
import { ROUTE, grantRoute } from './route';
import { spawnAlly, spawnEnemy } from './spawn';
import { damageWall, drainShield, isField, rayHitsSeg, segLen } from './walls';
import { atan2Turns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, SURF, TERRAIN, concMax, newSinks, runeMax, type Flame, type World } from './world';

export const FLAME = {
  /** The line's y, and the pylons' x from the east end: the well is by the first, the glass stops at the second, the cart lies between the last two. */
  lineY: 0, pylons: [24, 6, -24, -32],
  /** The first pylon's well, u from it that X reaches, u round it that has to be clear of goblins, and the goblins at it (one more a wizard past the first). */
  well: [21, 3], wellReach: 2.6, wellClear: 7, haulers: 3,
  /** u/s the glass runs west once the well is steady. */
  glassPace: 7,
  /** Volleys: ranks of arrows in one, s over which they land, damage each, s from the shout to the first rank (longer for the first volley), and s from one volley's shout to the next (sooner after the first, or a plain walk across outruns the second). */
  ranks: 4, rankSpan: 1, arrow: 20, warn: 1.7, firstWarn: 1.9, volleyEvery: 4, firstEvery: 3,
  /** The open stretch the arrows land on, x from and to: past it the cart is cover. */
  stretch: [-22, 5],
  /** u south of a pane it shelters from falling arrows, u past its ends, and Concentration each rank takes from the owner of a pane it lands on. */
  shade: 4, shadeEnd: 0.35, rankDrain: 3,
  /** u in front of an archer within which a pane stops what they loose; one volley from there breaks it. */
  muzzle: 4.5,
  /** u from their place within which an archer still looses with the others. */
  atPost: 2,
  /** s of burning the cart takes, and s of stamping that puts it out. */
  burn: 14, stampOut: 1.5,
  /** s after it is stamped out that it can't catch again. */
  smother: 1,
  /** Share of the cart a further hit of Fire burns at once, and s before the next can. */
  feed: 0.025, feedEvery: 0.4,
  /** The most of the cart that burns before a wizard has been at it: lit from far off it only gets a start. */
  unattended: 0.3,
  /** s from lighting to the first stamper, between the two of a pair, and between pairs for one wizard (shorter by `morePer` a wizard past the first). */
  first: 0.5, stagger: 1.2, every: 3, morePer: 0.35,
  /** How far north of the line stampers come from, and the most on their way to the fire or on it: `capBase` + `capPer` a wizard. */
  from: 9, capBase: 2, capPer: 2,
  /** s without being hit before a goblin that turned on you goes back to the fire. */
  back: 2,
  /** Share of a pane one goblin's blow takes off it. */
  crack: 0.1,
  /** u from its spot within which a stamper is on the cart. */
  onHeap: 1.1,
  /** The archers' places on the far bank. */
  archers: [[-20, -11.5], [-16, -11.5], [-12, -11.5], [-8, -11.5], [-4, -11.5], [0, -11.5]],
  /** The one guard: where he starts, where he holds the cart's east end, and u behind the wizard ahead he keeps. */
  guard: [25, 7], guardPost: [-23, 1.2], behind: 1.4,
  /** How near the line a wizard gets at the cart: it fills the causeway. */
  cartEdge: 0.8,
  /** Where the party starts over once the well is mended. */
  retry: [[10, 5], [12, 5], [10, 7], [12, 7]],
  /** s with everyone down before the step starts again. */
  again: 2.5,
  /** The share of health the fallen get up with when the well is mended, and when the wall shuts. */
  closedHp: 0.5,
} as const;

export const FLAME_PHASE = { well: 0, cart: 1, done: 2 } as const;
/** w.flame.state slots. */
export const FS = {
  phase: 0,
  /** Ticks since the last pair of stampers began (negative: the wait for the first). */
  wave: 1,
  /** Ticks with everyone down. */
  out: 2,
  /** Ticks the glass has been running west. */
  glass: 3,
  /** Ticks since the shout of the volley under way; 0 while none has been called. */
  volley: 4,
  /** Volleys called since the party last started. */
  volleys: 5,
  /** 1 once a wizard has been at the cart since the party last started: the archers hold. */
  held: 6,
  /** Seats that have been placed, a bit each. */
  seen: 7,
  /** What of the volley under way burst on a pane right in front of its archer, a bit each: rank * archers + archer. */
  burst: 8,
  /** Which of its arrows were loosed at all, the same way. */
  flown: 9,
} as const;
const FS_LEN = 10;
/** w.flame.wedge: the cart. */
export const FW = { burned: 0, lit: 1, stamp: 2, feedT: 3 } as const;
/** w.flame.tag: what a body is here. */
export const FTAG = { none: 0, heap: 1, stamper: 2, angry: 3, archer: 4, guard: 5, hauler: 6 } as const;

/** The cart's bodies, and where it lies (its ends' x). */
const PIECES = 4;
export const CART: readonly [number, number] = [FLAME.pylons[3], FLAME.pylons[2]];
const CART_MID = (CART[0] + CART[1]) / 2;

export const newFlame = (): Flame => ({
  state: new Int32Array(FS_LEN), wedge: new Float64Array(4), tag: new Uint8Array(MAX_BODIES),
  spotX: new Float64Array(MAX_BODIES), spotY: new Float64Array(MAX_BODIES),
  cracks: new Float64Array(MAX_WALLS), crackBorn: new Float64Array(MAX_WALLS), ...newSinks(),
});

const note = (w: World, text: string, x: number, y: number): void => { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: -1, x, y, ev: EV.wiped, text }); };

const wizards = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };

/** The closed glass in slot k, from x1 east to x2: the place's own field, which nothing wears down. */
function closeGlass(w: World, k: number, x1: number, x2: number): void {
  const wl = w.walls;
  wl.type[k] = WALL.barrier; wl.owner[k] = TERRAIN; wl.born[k] = 0;
  wl.x1[k] = x1; wl.x2[k] = x2; wl.y1[k] = wl.y2[k] = FLAME.lineY;
  wl.hp[k] = wl.maxHp[k] = 100; wl.charge[k] = 0;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  wl.els[k * N_EL + EL.shield - 1] = 1;
}

function body(w: World, i: number, tag: number, x: number, y: number): number {
  if (i >= 0) { const f = w.flame!; f.tag[i] = tag; f.spotX[i] = x; f.spotY[i] = y; }
  return i;
}

/** The west end of the running glass, x. */
export const glassEnd = (w: World): number => Math.max(FLAME.pylons[1], FLAME.pylons[0] - (FLAME.glassPace * w.flame!.state[FS.glass]) / 60);
/** The glass has run as far as it can. */
export const glassStopped = (w: World): boolean => w.flame!.state[FS.phase] === FLAME_PHASE.cart && glassEnd(w) <= FLAME.pylons[1];

/** The room as it starts: the first glass, the goblins at the well, the guard, the cart. */
export function layFlame(w: World): void {
  grantRoute(w, EL.life, ROUTE.life);
  grantRoute(w, EL.fire, ROUTE.fire);
  closeGlass(w, 0, FLAME.pylons[0], w.dims.w / 2);
  const each = (CART[1] - CART[0]) / PIECES;
  for (let p = 0; p < PIECES; p++) body(w, spawnEnemy(w, ARCH.heap, CART[0] + each * (p + 0.5), FLAME.lineY), FTAG.heap, 0, 0);
  haulers(w);
  guard(w, FLAME.guard[0], FLAME.guard[1]);
  w.flame!.state[FS.wave] = -T(FLAME.first);
  w.enc.state[0] = 1; // a fight is on: the downed stay down (sink.ts)
}

function haulers(w: World): void {
  const [wx, wy] = FLAME.well;
  for (let k = 0; k < FLAME.haulers + wizards(w) - 1; k++) {
    const x = wx - 2.4 + (k % 3) * 2, y = wy - 1.6 + (k >> 1);
    body(w, spawnEnemy(w, ARCH.swarmer, x, y, { face: 0.25 }), FTAG.hauler, x, y);
  }
}

const guard = (w: World, x: number, y: number): number => body(w, spawnAlly(w, ARCH.soldier, x, y, { face: 0.5 }), FTAG.guard, x, y);

/** Is the well free to steady: no goblin near it? */
export function wellClear(w: World): boolean {
  const b = w.bodies, [wx, wy] = FLAME.well;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && w.flame!.tag[i] === FTAG.hauler && len(b.x[i] - wx, b.y[i] - wy) < FLAME.wellClear) return false;
  return true;
}
/** Is wizard i near enough to the well for X? */
export const atWell = (w: World, i: number): boolean => len(w.bodies.x[i] - FLAME.well[0], w.bodies.y[i] - FLAME.well[1]) <= FLAME.wellReach;

/** The well is steady: Shield, the glass starts west, and the archers are there. */
function mend(w: World): void {
  const st = w.flame!.state;
  st[FS.phase] = FLAME_PHASE.cart;
  st[FS.glass] = 1;
  grantRoute(w, EL.shield, ROUTE.shield);
  archers(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.bodies.downed[s]) getUp(w, s, FLAME.closedHp);
  forgetFalls(w);
  note(w, 'The well steadies', FLAME.well[0], FLAME.well[1]);
}

const myPane = (w: World, k: number): boolean => w.walls.owner[k] >= 0 && isField(w, k);

/** The pane stamper i is up against on its way to its spot, or -1. */
export function paneInWay(w: World, i: number): number {
  const f = w.flame!, b = w.bodies, wl = w.walls, x = b.x[i], y = b.y[i];
  const dx = f.spotX[i] - x, dy = f.spotY[i] - y, d = len(dx, dy);
  if (d < 1e-6) return -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k) || segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) > b.r[i] + STRUCT.wallThickness + 0.15) continue;
    const t = rayHitsSeg(x, y, dx / d, dy / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < d) return k;
  }
  return -1;
}

/** Where a stamper is making for this tick: its spot on the cart, or where it stands (to beat on a pane). */
export function stamperSpot(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] !== FTAG.stamper) return undefined;
  return paneInWay(w, i) >= 0 ? [b.x[i], b.y[i]] : [f.spotX[i], f.spotY[i]];
}

/** Has wizard i crossed to the archers' side (a Blink over the ditch does it)? */
const across = (w: World, i: number): boolean => w.bodies.y[i] < FLAME.lineY - FLAME.cartEdge;

/** An archer keeps its place on the far bank, where what it looses is the volley's, until a wizard comes across: then it fights. */
export function archerRest(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] !== FTAG.archer) return undefined;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && !b.downed[s] && across(w, s)) return undefined;
  return [f.spotX[i], f.spotY[i]];
}

/** Which way a stamper faces where it stands: at the pane it is beating, else as it came. */
export function stamperFace(w: World, i: number): number {
  const k = paneInWay(w, i), b = w.bodies, wl = w.walls;
  return k < 0 ? b.face[i] : atan2Turns((wl.y1[k] + wl.y2[k]) / 2 - b.y[i], (wl.x1[k] + wl.x2[k]) / 2 - b.x[i]);
}

/** How broken the pane segment in slot k is, 0..1, by the blows counted on it (a barrier has no health of its own). */
export const crackedOf = (w: World, k: number): number => (w.flame!.crackBorn[k] === w.walls.born[k] + 1 ? w.flame!.cracks[k]! : 0);

/** A blow cracks the whole pane it lands on; enough of them break it. */
function crack(w: World, k: number, share: number): void {
  const f = w.flame!, wl = w.walls, owner = wl.owner[k], born = wl.born[k];
  for (let n = 0; n < MAX_WALLS; n++) {
    if (wl.owner[n] !== owner || wl.born[n] !== born || !isField(w, n)) continue;
    f.cracks[n] = crackedOf(w, n) + share;
    f.crackBorn[n] = born + 1;
    if (f.cracks[n]! < 1 - 1e-6) continue;
    wl.type[n] = WALL.none;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: owner, x: (wl.x1[n] + wl.x2[n]) / 2, y: (wl.y1[n] + wl.y2[n]) / 2, amount: 0.8, look: EL.shield, ev: EV.wallBreak });
  }
}

/** Is body i on its spot and able to stamp? */
export const stamping = (w: World, i: number): boolean => {
  const f = w.flame!, b = w.bodies;
  return f.tag[i] === FTAG.stamper && b.kind[i] === KIND.enemy && !b.stun[i] && !b.frozen[i] && !b.down[i]
    && len(b.x[i] - f.spotX[i], b.y[i] - f.spotY[i]) <= FLAME.onHeap && paneInWay(w, i) < 0;
};

/** Sends a stamper over the causeway: mostly to the part of the cart one pane covers, the fourth to the guard's end. */
function send(w: World): void {
  let sent = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.flame!.tag[i] === FTAG.stamper && w.bodies.kind[i] === KIND.enemy) sent++;
  const at = [-0.9, 1, -2.2, 2.9][sent & 3];
  body(w, spawnEnemy(w, ARCH.swarmer, CART_MID + at * 1.2, FLAME.lineY - FLAME.from, { face: 0.25 }), FTAG.stamper, CART_MID + at, FLAME.lineY - 0.3);
}

/** The cart: what touched it this tick, the burning, the stamping. */
function burnCart(w: World): void {
  const f = w.flame!, b = w.bodies, v = f.wedge, was = v[FW.burned];
  let touched = false, hit = false, stamp = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    if (f.tag[i] === FTAG.heap) {
      // only Fire gets this far (onlyFire; the mode skips blows), so any hit since last tick is Fire
      if (b.lastHit[i] > 0) hit = true;
      if (hit || b.burn[i] > 0) touched = true;
      b.lastHit[i] = 0; b.burn[i] = 0; b.burnPool[i] = 0; b.hp[i] = b.maxHp[i];
    } else if (stamping(w, i)) stamp = true;
  }
  if (v[FW.feedT] > 0) v[FW.feedT]--;
  if (!glassStopped(w)) return;
  if (!v[FW.lit]) {
    v[FW.stamp] = 0;
    if (!touched || v[FW.feedT] > 0) return;
    v[FW.lit] = 1; v[FW.feedT] = T(FLAME.feedEvery);
    note(w, 'It catches', CART_MID, FLAME.lineY);
  } else if (hit && !v[FW.feedT] && !stamp) {
    v[FW.burned] += FLAME.feed; v[FW.feedT] = T(FLAME.feedEvery);
  }
  if (stamp) {
    if (++v[FW.stamp] >= T(FLAME.stampOut)) { v[FW.lit] = 0; v[FW.stamp] = 0; v[FW.feedT] = T(FLAME.smother); note(w, 'Stamped out', CART_MID, FLAME.lineY); return; }
  } else {
    if (v[FW.stamp] > 0) v[FW.stamp]--;
    v[FW.burned] += 1 / T(FLAME.burn);
  }
  if (!f.state[FS.held]) v[FW.burned] = Math.min(v[FW.burned], Math.max(FLAME.unattended, was));
  if (v[FW.burned] >= 1) { v[FW.burned] = 1; v[FW.lit] = 0; burned(w); }
}

/** The cart is ash: the glass closes, and the fight is over. */
function burned(w: World): void {
  const f = w.flame!, b = w.bodies;
  closeGlass(w, 1, -w.dims.w / 2, FLAME.pylons[0]);
  f.state[FS.phase] = FLAME_PHASE.done;
  f.state[FS.volley] = 0;
  w.enc.state[0] = 0; // nobody stays down
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.downed[s]) getUp(w, s, FLAME.closedHp);
  // the cart is gone, and what was caught inside the line with it; what is outside can't reach anyone
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && (f.tag[i] === FTAG.heap || b.y[i] >= FLAME.lineY)) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  note(w, 'The wall is shut', FLAME.pylons[2], FLAME.lineY);
}

function archers(w: World): void {
  for (const [x, y] of FLAME.archers) body(w, spawnEnemy(w, ARCH.caster, x, y, { face: 0.25 }), FTAG.archer, x, y);
}

/** Is a wizard who is up out on the open stretch? */
export function inTheOpen(w: World, i: number): boolean {
  const b = w.bodies;
  return b.kind[i] === KIND.wizard && !b.downed[i] && b.x[i] > FLAME.stretch[0] && b.x[i] < FLAME.stretch[1] && !across(w, i);
}

/** Is a wizard who is up at the cart: past the open stretch, on this side of the ditch? */
export function atCart(w: World, i: number): boolean {
  const b = w.bodies;
  return b.kind[i] === KIND.wizard && !b.downed[i] && b.x[i] <= FLAME.stretch[0] && !across(w, i);
}

/** The pane that shelters a spot on the stretch from falling arrows (they come over it from the north), or -1. */
export function shelter(w: World, x: number, y: number): number {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k)) continue;
    const a = Math.min(wl.x1[k], wl.x2[k]), b = Math.max(wl.x1[k], wl.x2[k]);
    if (x < a - FLAME.shadeEnd || x > b + FLAME.shadeEnd) continue;
    const at = b - a < 1e-6 ? wl.y1[k] : wl.y1[k] + (wl.y2[k] - wl.y1[k]) * ((Math.max(a, Math.min(b, x)) - wl.x1[k]) / (wl.x2[k] - wl.x1[k]));
    if (y > at && y <= at + FLAME.shade) return k;
  }
  return -1;
}

/** Ticks from the shout to the first rank, of the volley under way. */
export const warnTicks = (w: World): number => T(w.flame!.state[FS.volleys] <= 1 ? FLAME.firstWarn : FLAME.warn);

/** Archer n, if they still stand and are at their place (not off fighting a wizard who crossed): their body, or -1. */
function archerBody(w: World, n: number): number {
  const b = w.bodies, f = w.flame!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.archer && b.kind[i] === KIND.enemy && f.spotX[i] === FLAME.archers[n][0] && len(b.x[i] - f.spotX[i], b.y[i] - f.spotY[i]) <= FLAME.atPost) return i;
  return -1;
}
/** The part of the stretch archer n's arrows land on, x from and to: an even share each, west to east. */
export function archerShare(n: number): [number, number] {
  const [a, b] = FLAME.stretch, each = (b - a) / FLAME.archers.length;
  return [a + each * n, a + each * (n + 1)];
}
/** The pane right in front of archer n, which their arrows burst on, or -1. */
export function muzzled(w: World, n: number): number {
  const wl = w.walls, [x, y] = FLAME.archers[n];
  let best: number = FLAME.muzzle, hit = -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k)) continue;
    const t = rayHitsSeg(x, y, 0, 1, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < best) { best = t; hit = k; }
  }
  return hit;
}
/** The archer whose arrows land at x, or -1. */
export const archerOver = (x: number): number => FLAME.archers.findIndex((_, n) => { const [a, b] = archerShare(n); return x >= a && x < b; });
/** What becomes of archer n's arrows in rank r of the volley under way: none are loosed, they burst on a pane right in front, or they land. */
export function arrowsOf(w: World, n: number, r: number): 'none' | 'burst' | 'land' {
  const st = w.flame!.state, landed = st[FS.volley] - warnTicks(w) >= Math.round((T(FLAME.rankSpan) * r) / (FLAME.ranks - 1));
  const bit = 1 << (r * FLAME.archers.length + n);
  if (landed) return !(st[FS.flown] & bit) ? 'none' : st[FS.burst] & bit ? 'burst' : 'land';
  return archerBody(w, n) < 0 ? 'none' : muzzled(w, n) >= 0 ? 'burst' : 'land';
}

const ARROW = new Uint8Array(N_EL);
ARROW[EL.arcane - 1] = 1;

/** One rank: it bursts on any pane right in front of the archers, and elsewhere comes down on whoever stands in the open and on the panes out there. */
function rank(w: World, r: number): void {
  const b = w.bodies, wl = w.walls, src = FLAME.archers.map((_, n) => archerBody(w, n)), at = FLAME.archers.map((_, n) => muzzled(w, n));
  const lands = (x: number): number => { const n = archerOver(x); return n >= 0 && at[n] < 0 ? src[n] : -1; };
  at.forEach((k, n) => {
    if (src[n] < 0) return;
    const bit = 1 << (r * at.length + n);
    w.flame!.state[FS.flown] |= bit;
    if (k >= 0) w.flame!.state[FS.burst] |= bit;
  });
  setHitKind(HIT_KIND.other);
  for (let s = 0; s < MAX_SEATS; s++) {
    const by = lands(b.x[s]);
    if (by < 0 || !inTheOpen(w, s) || shelter(w, b.x[s], b.y[s]) >= 0) continue;
    hitEvent(w, s, applyHit(w, s, ARROW, 0, { scale: FLAME.arrow / DAMAGE.arcane, heal: false, scald: false, freeze: false, source: by, dirX: 0, dirY: 1, push: 0 }), EL.arcane);
  }
  // once a pane, however wide it is drawn: its own upkeep already grows with its width. why: design/2026-12-23-shield-walls-anywhere
  const close = (k: number): boolean => at.some((p, n) => p === k && src[n] >= 0);
  const cast = (test: (k: number) => boolean, then: (k: number) => void): void => {
    const hit = Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => myPane(w, k) && test(k));
    for (const k of hit) if (hit.find((j) => wl.owner[j] === wl.owner[k] && wl.born[j] === wl.born[k]) === k) then(k);
  };
  cast((k) => close(k) || lands((wl.x1[k] + wl.x2[k]) / 2) >= 0, (k) => drainShield(w, wl.owner[k], FLAME.rankDrain));
  // the arrows of a pane's nearest archers all strike it at full force
  for (let n = 0; n < at.length; n++) if (at[n] >= 0 && src[n] >= 0) damageWall(w, at[n], 0, 0, FLAME.archers[n][0], FLAME.archers[n][1]);
  // the volley's last rank breaks it, also a pane that came up halfway through
  cast(close, (k) => crack(w, k, r === FLAME.ranks - 1 ? 1 : 1 / FLAME.ranks));
}

/** The archers: a shout, a wait, the ranks, and the next shout, for as long as somebody is out in the open and nobody has been at the cart. */
function volleys(w: World): void {
  const st = w.flame!.state;
  if (!glassStopped(w)) return;
  for (let s = 0; s < MAX_SEATS; s++) if (atCart(w, s)) st[FS.held] = 1;
  if (!FLAME.archers.some((_, n) => archerBody(w, n) >= 0)) { st[FS.volley] = 0; return; } // nobody left to loose
  if (!st[FS.volley]) {
    if (st[FS.held]) return;
    let out = false;
    for (let s = 0; s < MAX_SEATS; s++) if (inTheOpen(w, s)) out = true;
    if (!out) return;
    st[FS.volleys]++; st[FS.burst] = st[FS.flown] = 0;
    note(w, 'Loose!', FLAME.archers[2][0], FLAME.archers[2][1]);
  }
  const t = ++st[FS.volley], at = t - warnTicks(w);
  for (let r = 0; r < FLAME.ranks; r++) if (at === Math.round((T(FLAME.rankSpan) * r) / (FLAME.ranks - 1))) rank(w, r);
  if (t >= T(st[FS.volleys] <= 1 ? FLAME.firstEvery : FLAME.volleyEvery) && at >= T(FLAME.rankSpan)) st[FS.volley] = 0;
}

/** The stampers: sent in pairs while the cart burns, turned for a moment on whoever hits them, beating down panes in their way. */
function stampers(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, n = wizards(w);
  let coming = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || (f.tag[i] !== FTAG.stamper && f.tag[i] !== FTAG.angry)) continue;
    // a goblin turns on whoever hits it, and goes back once left alone
    f.tag[i] = b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < T(FLAME.back) ? FTAG.angry : FTAG.stamper;
    coming++;
    if (f.tag[i] === FTAG.angry) continue;
    const k = paneInWay(w, i);
    if (k < 0 || b.ai[i] !== AI.cooldown || b.aiT[i] !== 0) continue; // the tick its blow lands
    damageWall(w, k, ARCHETYPES[b.arch[i]].damage, 0, b.x[i], b.y[i]);
    crack(w, k, FLAME.crack);
  }
  if (!f.wedge[FW.lit]) return;
  const t = ++st[FS.wave], gap = T(FLAME.every / (1 + FLAME.morePer * (n - 1))), cap = FLAME.capBase + FLAME.capPer * n;
  if ((t === 0 || t === T(FLAME.stagger)) && coming < cap) send(w);
  if (t >= Math.max(gap, T(FLAME.stagger) + 1)) st[FS.wave] = -1;
}

/** Where the guard goes: the cart's east end once it burns, else close behind the wizard furthest west. */
export function lineGuardPost(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] !== FTAG.guard) return undefined;
  if (f.wedge[FW.lit]) return [FLAME.guardPost[0], FLAME.guardPost[1]];
  let by = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && !b.downed[s] && (by < 0 || b.x[s] < b.x[by])) by = s;
  return by < 0 || f.state[FS.phase] === FLAME_PHASE.well ? [f.spotX[i], f.spotY[i]] : [b.x[by] + 0.6, b.y[by] + FLAME.behind];
}

/**
 * Alone and shot down in the open, you don't get up there by yourself (sink.ts): the crossing starts over. Otherwise
 * running straight across costs one fall and is quicker than crossing behind your glass. why: code/2026-12-22-flame-volleys
 */
function noRiseInTheOpen(w: World): void {
  const f = w.flame!, b = w.bodies;
  if (!glassStopped(w) || f.state[FS.held]) return;
  for (let s = 0; s < MAX_SEATS; s++) if (b.x[s] > FLAME.stretch[0] && b.x[s] < FLAME.stretch[1] && !across(w, s) && risesAlone(w, s)) f.falls[s] = 2;
}

/** Everyone down: up again at the last closed glass. What has burned stays burned. */
function restart(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, s = w.seats, wl = w.walls, well = st[FS.phase] === FLAME_PHASE.well;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] !== FTAG.heap && b.kind[i] !== KIND.none) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] !== TERRAIN && wl.type[k] !== WALL.none) wl.type[k] = WALL.none;
  w.missiles.alive.fill(0);
  // nothing still burning may relight the cart by itself
  w.zones.type.fill(0);
  for (let c = 0; c < w.surf.kind.length; c++) if (w.surf.kind[c] === SURF.fire) w.surf.life[c] = 1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.heap) b.burn[i] = b.burnPool[i] = b.lastHit[i] = 0;
  f.wedge[FW.lit] = 0;
  st[FS.wave] = -T(FLAME.first); st[FS.out] = st[FS.volley] = st[FS.volleys] = st[FS.held] = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i]) continue;
    const [x, y] = well ? w.starts[i] : FLAME.retry[i];
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    getUp(w, i, 1);
    for (let e = 1; e <= N_EL; e++) s.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    s.conc[i] = concMax(w, i);
  }
  forgetFalls(w);
  if (well) { haulers(w); guard(w, FLAME.guard[0], FLAME.guard[1]); } else { archers(w); guard(w, FLAME.retry[0][0] + 1, FLAME.retry[0][1] + 1); }
  note(w, 'Again', b.x[0], b.y[0]);
}

/** X: steadies the well once it is clear, and starts the room over once it is done. */
export function flamePress(w: World, inputs: readonly PlayerInput[]): void {
  const f = w.flame!, s = w.seats, phase = f.state[FS.phase];
  if (phase === FLAME_PHASE.cart) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !s.active[i] || !(inp.buttons & ~s.prevButtons[i] & BTN.use)) continue;
    if (phase === FLAME_PHASE.well) {
      if (w.bodies.downed[i] || !atWell(w, i) || !wellClear(w)) continue;
      mend(w);
      return;
    }
    const b = w.bodies, wl = w.walls;
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) { b.kind[j] = KIND.none; f.tag[j] = FTAG.none; }
    for (let k = 0; k < MAX_WALLS; k++) wl.type[k] = WALL.none;
    f.state.fill(0); f.wedge.fill(0); f.cracks.fill(0); f.crackBorn.fill(0);
    w.party!.pools[EL.shield - 1] = 0;
    for (let t = 0; t < MAX_SEATS; t++) s.conc[t] = concMax(w, t);
    restart(w);
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) { b.kind[j] = KIND.none; f.tag[j] = FTAG.none; }
    layFlame(w);
    return;
  }
}

/** A player who joins once the glass has moved on starts with the party, not back at the east end. */
function placeJoiners(w: World): void {
  const st = w.flame!.state, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || st[FS.seen] & (1 << s)) continue;
    st[FS.seen] |= 1 << s;
    if (st[FS.phase] === FLAME_PHASE.well) continue;
    b.x[s] = FLAME.retry[s][0]; b.y[s] = FLAME.retry[s][1];
    w.seats.conc[s] = concMax(w, s);
  }
}

/** Ticks the last rank of the volley under way has still to land (0 or less: it is on the ground, or none is called). */
export const volleyLeft = (w: World): number => (w.flame!.state[FS.volley] ? warnTicks(w) + T(FLAME.rankSpan) - w.flame!.state[FS.volley] : 0);

/** Where nobody walks: through the cart, which fills the causeway, and out ahead of the glass before it has stopped (else a friend at the cart lights it before a volley is called). */
function keepIn(w: World): void {
  const b = w.bodies;
  if (!glassStopped(w)) for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.x[s] < FLAME.pylons[1]) b.x[s] = FLAME.pylons[1];
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.x[s] > CART[0] - 3 && b.x[s] < CART[1] + 3 && Math.abs(b.y[s] - FLAME.lineY) < FLAME.cartEdge) b.y[s] = FLAME.lineY + (b.y[s] < FLAME.lineY ? -1 : 1) * FLAME.cartEdge;
}

/** The room each tick, after the seats and before the enemies. */
export function tickFlame(w: World): void {
  const st = w.flame!.state;
  placeJoiners(w);
  if (st[FS.phase] === FLAME_PHASE.done) return;
  keepIn(w);
  tickSink(w);
  noRiseInTheOpen(w);
  if (allDown(w)) { if (++st[FS.out] >= T(FLAME.again)) restart(w); return; }
  st[FS.out] = 0;
  if (st[FS.phase] === FLAME_PHASE.well) return;
  if (!glassStopped(w)) {
    st[FS.glass]++;
    closeGlass(w, 1, glassEnd(w), FLAME.pylons[0]);
    if (glassStopped(w)) note(w, 'The wall stops: a cart is in its way', FLAME.pylons[1], FLAME.lineY);
  }
  burnCart(w);
  if ((st[FS.phase] as number) === FLAME_PHASE.done) return;
  stampers(w);
  volleys(w);
}
