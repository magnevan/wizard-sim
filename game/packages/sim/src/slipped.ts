/**
 * What gets in at the shield fight (flame.ts), in the opening: three cinders dash through the gap ahead of the cart and
 * away down the ramp, leaving small fires that mark the way. Those too late for it sit down in the cart as it burns, and
 * are still there when the wall shuts. Then the young guard comes up the ramp to say what got past.
 * why: design/2026-12-23-what-got-past-the-wall
 */
import { ARCH } from './archetypes';
import { douseBlazes, kindle } from './blazes';
import { T } from './config';
import { EL } from './elements';
import { turnToward } from './enemies';
import { FLAME_PHASE, CART, FLAME, FS, FTAG, FW, flameSite, wallShut } from './flame';
import { len } from './geom';
import { spawnAlly, spawnEnemy } from './spawn';
import { floorDisc } from './surfaces';
import { atan2Turns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const SLIPPED = {
  /** How many get through, how many times their walk they run, from how far north, u between them, where on the ramp they are gone, u south, and s that anything waits for them to be over the line. */
  through: 3, pace: 2.2, from: 13, apart: 1.5, gone: 72, across: 3,
  /** The middle of the ramp, x, and where it begins. */
  ramp: -32, rampTop: 13,
  /** The small fires by the ramp: two at its top and two at its foot; how big; s between feeding them; their life, in shares of a floor fire's; how near a wizard has to be for them to burn at all; and how far down the slope the ones at the foot take over. */
  fires: [[-34.5, 20], [-29, 26.5], [-35, 73], [-29, 76]], fire: 1.3, feed: 1, burns: 0.2, near: 45, foot: 45,
  /** Where the late ones sit, u from the cart's middle and north of the line, how far off they come from, and s after the wall begins to shut that they stay, and s they have to be off. */
  seats: [[-3, -0.8], [3.4, -0.8], [0.4, -1.3]], late: 12, stay: 7, off: 4,
  /** The flame the cart is to them, u. */
  cart: 4,
  /** s after the wall stands shut that the young guard sets off, from how far down the ramp, how near he comes to a wizard, from how near he speaks, s after which he calls out instead, and from how far. */
  news: 0.5, rises: 34, meets: 3, speaks: 10, latest: 12, calls: 55,
} as const;

const mid = (): number => (CART[0] + CART[1]) / 2;
function nearestWizard(w: World, x: number, y: number): number {
  const b = w.bodies;
  let best = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    const l = len(b.x[s] - x, b.y[s] - y);
    if (l < d) { d = l; best = s; }
  }
  return best;
}
const tagged = (w: World, tag: number, i: number): boolean => w.flame!.tag[i] === tag && w.bodies.kind[i] !== KIND.none;

/** Does body i belong to those that got in, or that sit in the cart? The fight's own rules leave it alone. */
export const isCinder = (w: World, i: number): boolean => tagged(w, FTAG.slipped, i) || tagged(w, FTAG.late, i);

function send(w: World, tag: number, x: number, y: number, sx: number, sy: number): void {
  const o = flameSite(w.def)!, f = w.flame!, i = spawnEnemy(w, ARCH.cinder, o.x + x, o.y + y, { face: 0.25 });
  if (i < 0) return;
  f.tag[i] = tag; f.spotX[i] = sx; f.spotY[i] = sy; w.bodies.speedMult[i] = SLIPPED.pace;
}

/** Are they on their way in, not yet over the line? The archers and their prompt wait for it. */
export function crossing(w: World): boolean {
  const f = w.flame!, o = flameSite(w.def)!, t = f.state[FS.slips];
  if (!t || t > T(SLIPPED.across)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (tagged(w, FTAG.slipped, i) && w.bodies.y[i] < o.y + FLAME.lineY + 1) return true;
  return false;
}

/** The wall sets off for the gap: they run in ahead of it and the cart. */
export function slipIn(w: World): void {
  const st = w.flame!.state;
  if (st[FS.slips]) return;
  st[FS.slips] = 1;
  for (let k = 0; k < SLIPPED.through; k++) { const x = mid() + (k - 1) * 1.2; send(w, FTAG.slipped, x, FLAME.lineY - SLIPPED.from - k * SLIPPED.apart, x, FLAME.lineY + 5); }
}

/** The cart burns: it draws those left outside. */
function drawLate(w: World): void {
  const f = w.flame!, st = f.state, o = flameSite(w.def)!;
  // (its wreck glows on under them until they go)
  const glows = st[FS.phase] === FLAME_PHASE.done && st[FS.shut] < T(SLIPPED.stay);
  if (!f.wedge[FW.lit] && !glows) { if (st[FS.phase] === 1) douseBlazes(w, o.x + mid(), o.y + FLAME.lineY, 1); return; }
  if (w.clock[0] % T(1) === 0) kindle(w, o.x + mid(), o.y + FLAME.lineY, SLIPPED.cart, 1.5, { src: f.tag.indexOf(FTAG.heap) });
  if (st[FS.drawn]) return;
  st[FS.drawn] = 1;
  for (const [x, y] of SLIPPED.seats) send(w, FTAG.late, mid() + x, FLAME.lineY - SLIPPED.late, mid() + x, FLAME.lineY + y);
}

/**
 * The fires by the ramp, at its top or, once somebody is well down it, at its foot. Never both, and none on the slope:
 * floor fire is drawn at one height. hack: issue #667
 */
function feedFires(w: World): void {
  const b = w.bodies, o = flameSite(w.def)!, foot = FLAME.lineY + SLIPPED.foot;
  let low = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && Math.abs(b.x[s] - o.x - SLIPPED.ramp) < SLIPPED.near) low = Math.max(low, b.y[s] - o.y);
  if (low === -Infinity || low > foot + SLIPPED.near) return;
  // (each from about when they pass it)
  for (const [x, y] of SLIPPED.fires) if ((y > foot) === (low > foot) && w.flame!.state[FS.slips] > T(2 + y / 8)) floorDisc(w, o.x + x, o.y + y, SLIPPED.fire, EL.fire, SLIPPED.burns);
}

/** Each tick from the moment they are in. */
export function tickSlipped(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, o = flameSite(w.def)!;
  if (!st[FS.slips]) return;
  st[FS.slips]++;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!tagged(w, FTAG.slipped, i)) continue;
    const y = b.y[i] - o.y;
    // through the gap, across to the ramp, and down it
    if (y > FLAME.lineY + 3) f.spotX[i] = SLIPPED.ramp + (f.spotX[i] - SLIPPED.ramp) * 0.97;
    if (y > FLAME.lineY + 3) f.spotY[i] = y < SLIPPED.rampTop ? SLIPPED.rampTop + 1 : SLIPPED.gone + 5;
    if (y > SLIPPED.gone) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  }
  drawLate(w);
  if (w.clock[0] % T(SLIPPED.feed) === 0) feedFires(w);
  bringNews(w);
}

/** The young guard who brings the news, or -1. */
export const newsBody = (w: World): number => (w.flame ? w.flame.tag.findIndex((_, i) => tagged(w, FTAG.news, i)) : -1);
/** Is he near enough to somebody to say it, or has he been long enough on his way to call out to them (talk.ts)? */
export function bearsNews(w: World): boolean {
  const i = newsBody(w), s = i < 0 ? -1 : nearestWizard(w, w.bodies.x[i], w.bodies.y[i]), b = w.bodies;
  return s >= 0 && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < (w.flame!.state[FS.news] > T(SLIPPED.latest) ? SLIPPED.calls : SLIPPED.speaks);
}

function bringNews(w: World): void {
  const st = w.flame!.state, b = w.bodies, o = flameSite(w.def)!;
  if (wallShut(w) < T(SLIPPED.news)) return;
  let i = newsBody(w);
  if (!st[FS.news]) {
    i = spawnAlly(w, ARCH.guide, o.x + SLIPPED.ramp, o.y + SLIPPED.rises, { face: 0.75 });
    if (i < 0) return; // no room: tried again next tick
    w.flame!.tag[i] = FTAG.news; w.flame!.spotX[i] = 0;
  }
  st[FS.news]++;
  if (i < 0) return;
  const s = nearestWizard(w, b.x[i], b.y[i]), d = s < 0 ? Infinity : len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
  if (s < 0 || d > SLIPPED.meets + 0.5) return;
  w.flame!.spotX[i] = 1; // (there: he stays)
  turnToward(w, i, atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]));
}

/** Where he goes: up the ramp, and to the nearest wizard on the strip. */
export function newsPost(w: World, i: number): [number, number] | undefined {
  if (!tagged(w, FTAG.news, i)) return undefined;
  const b = w.bodies, o = flameSite(w.def)!, y = b.y[i] - o.y;
  if (y > SLIPPED.rampTop) return [o.x + SLIPPED.ramp, o.y + SLIPPED.rampTop - 1];
  const s = nearestWizard(w, b.x[i], b.y[i]);
  if (s < 0) return undefined;
  const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy);
  if (d <= SLIPPED.meets || b.y[s] - o.y > SLIPPED.rampTop || w.flame!.spotX[i]) return undefined;
  return [b.x[s] - (dx / d) * SLIPPED.meets, b.y[s] - (dy / d) * SLIPPED.meets];
}
