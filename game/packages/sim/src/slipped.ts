/**
 * What gets in at the shield fight (flame.ts), in the opening: three small goblins. As the burning log cart is about to give way they
 * run up to it from the goblins' side; as it does they snatch burning sticks out of it, run past the wizards through the gap the
 * wall is closing, and away down the ramp and round onto the road to the dry basin, leaving small fires that mark the way. Down there they wait for somebody to see them, and run
 * on. Meanwhile the young guard comes up the ramp to say what got past.
 * why: design/2026-12-23-goblins-with-torches
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { EL } from './elements';
import { turnToward } from './enemies';
import { FLAME_PHASE, CART, FLAME, FS, FTAG, FW, flameSite, wallShut } from './flame';
import { len } from './geom';
import { spawnAlly, spawnEnemy } from './spawn';
import { floorDisc, surfAt } from './surfaces';
import { atan2Turns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, SURF, type World } from './world';

type Pt = readonly [number, number];

export const SLIPPED = {
  /** The middle of the ramp, x, and where it begins. */
  ramp: -32, rampTop: 13,
  /** How much of the cart has burned (a share) when they come, where they stop at it (u from its middle, and from the line), how far north they come from, and u/s they come at. */
  come: 0.83, seats: [[-2.6, -1.9], [2.6, -1.9], [0, -2.1]], from: 12, pace: 6.2,
  /** s from the cart giving way that they take to pull a stick out of it, u/s they run past at, and how near the line they have to be to reach one, u. */
  snatch: 0.55, cross: 6.2, reach: 2.6,
  /** s after the wall sets off again by which one that isn't over the line is left outside, and makes off. */
  barred: 3,
  /** Their way from the cart: down the ramp, over the corner of the lawn and along the road, to the burning handcart at the water well (basin.ts), where they are lost among the others. */
  way: [[-28, 0], [-31, 9], [-32, 16], [-32, 70], [-24, 76], [-14, 85], [-4, 91], [34, 91], [54, 94.5], [62.5, 104.5]] as readonly Pt[],
  /** u between them abreast, and how far ahead on the way they look. */
  apart: 1.1, ahead: 2.5,
  /** The small fires they drop, as they pass, and how big each is (the ramp is narrow: along its east side); s between feeding them; their life, in shares of a floor fire's; how near a wizard has to be for them to burn; and u on from one that everybody has to be for it to be let go. */
  fires: [[-34.4, 11, 1.3], [-29.4, 19, 1.3], [-34.4, 26.5, 1.3], [-30.9, 34, 0.8], [-30.9, 43, 0.8], [-30.9, 53, 0.8], [-30.9, 63, 0.8], [-24.5, 78, 1.3], [-12.5, 84.5, 1.3], [-1, 93, 1.3], [13, 89, 1.3], [25, 92.5, 1.3]] as readonly (readonly [number, number, number])[], feed: 1, burns: 0.5, near: 45, past: 4,
  /** The fire at the bend, which burns even if none of them comes that far, or not within `held` s, and how far, u past it and from the way's end, they dash whoever is near; and from how far, u, one tosses its fire ahead. */
  bend: 7, held: 17, until: 2, home: 42, toss: 2.5,
  /** u/s they run at down the ramp and on the last of the way; u off a wizard (a u down the picture counts for `tall`, as less of it shows) under which they bolt, and over which they dawdle, and stop to be seen; and u/s at each. */
  dash: 6.8, close: 7, far: 13, lost: 19, tall: 1.6, bolt: 6.6, run: 5.4, dawdle: 2.6,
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

/** Does body i belong to those that got in, or that have come to the cart for fire? The fight's own rules leave it alone. */
export const isTorchbearer = (w: World, i: number): boolean => tagged(w, FTAG.slipped, i) || tagged(w, FTAG.late, i);

function send(w: World, x: number, y: number, sx: number, sy: number): void {
  const o = flameSite(w.def)!, f = w.flame!, i = spawnEnemy(w, ARCH.torchbearer, o.x + x, o.y + y, { face: 0.25 });
  if (i < 0) return;
  f.tag[i] = FTAG.late; f.spotX[i] = sx; f.spotY[i] = sy; w.bodies.speedMult[i] = SLIPPED.pace / ARCHETYPES[ARCH.torchbearer].speed;
}

/** Is body i waiting at the cart for its fire? A party's own Fire on the cart reaches it there, and does it no harm (Mode.spares): three get in, whoever burns the cart. */
export const waitsForFire = (w: World, i: number): boolean => tagged(w, FTAG.late, i);

/** The cart is nearly through: they come for its fire. */
function come(w: World): void {
  const f = w.flame!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (waitsForFire(w, i)) { b.hp[i] = b.maxHp[i]; b.burn[i] = b.burnPool[i] = 0; }
  if (f.state[FS.drawn] || !f.wedge[FW.lit] || f.wedge[FW.burned] < SLIPPED.come) return;
  f.state[FS.drawn] = 1;
  for (const [x, y] of SLIPPED.seats) send(w, mid() + x, FLAME.lineY - SLIPPED.from, mid() + x, FLAME.lineY + y);
}

/** How far along their way a place is, u: at its nearest point (counted from the site, as the way is). */
export function alongWay(x: number, y: number): number {
  let best = Infinity, at = 0, sum = 0;
  for (let k = 1; k < SLIPPED.way.length; k++) {
    const [ax, ay] = SLIPPED.way[k - 1], [bx, by] = SLIPPED.way[k], l = len(bx - ax, by - ay);
    const f = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (l * l))), d = len(x - ax - f * (bx - ax), y - ay - f * (by - ay));
    if (d < best) { best = d; at = sum + f * l; }
    sum += l;
  }
  return at;
}
/** The place `u` along it, `side` u to its right. */
function placeOnWay(u: number, side: number): [number, number] {
  for (let k = 1; ; k++) {
    const [ax, ay] = SLIPPED.way[k - 1], [bx, by] = SLIPPED.way[k], l = len(bx - ax, by - ay);
    if (u > l && k < SLIPPED.way.length - 1) { u -= l; continue; }
    const f = Math.min(1, u / l), dx = (bx - ax) / l, dy = (by - ay) / l;
    return [ax + (bx - ax) * f - dy * side, ay + (by - ay) * f + dx * side];
  }
}

/** How fast the one at (x, y), `u` along the way, runs: ahead of whoever is behind it, and not at all while nobody can see it. */
function pace(w: World, x: number, y: number, u: number): number {
  const b = w.bodies, o = flameSite(w.def)!, [ex, ey] = SLIPPED.fires[SLIPPED.bend], [hx, hy] = SLIPPED.way[SLIPPED.way.length - 1];
  if (u < alongWay(ex, ey) + SLIPPED.until || u > alongWay(hx, hy) - SLIPPED.home) return SLIPPED.dash;
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    const wx = b.x[s] - o.x, wy = b.y[s] - o.y;
    if (alongWay(wx, wy) > u + 1) continue; // (it waits for whoever is behind it, not for those who have gone ahead)
    d = Math.min(d, len(wx - x, (wy - y) * SLIPPED.tall));
  }
  return d < SLIPPED.close || d === Infinity ? SLIPPED.bolt : d < SLIPPED.far ? SLIPPED.run : d < SLIPPED.lost ? SLIPPED.dawdle : 0;
}

/** Those on their way: each drops the fires it passes. Returns how many there are. */
function runOn(w: World): number {
  const f = w.flame!, st = f.state, b = w.bodies, o = flameSite(w.def)!, end = SLIPPED.way[SLIPPED.way.length - 1];
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (tagged(w, FTAG.late, i)) {
      n++;
      if (st[FS.shut] < T(SLIPPED.snatch) || b.y[i] - o.y < FLAME.lineY - SLIPPED.reach) continue;
      f.tag[i] = FTAG.slipped; // it has its stick
      n--;
    }
    if (!tagged(w, FTAG.slipped, i)) continue;
    const x = b.x[i] - o.x, y = b.y[i] - o.y;
    if (y < FLAME.lineY && st[FS.shut] > T(SLIPPED.barred)) { f.tag[i] = FTAG.pusher; b.speedMult[i] = 1; continue; } // (flame.ts scatter)
    if (len(x - end[0], y - end[1]) < 1.5) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; continue; }
    // straight over the line first, wherever at the cart it stood
    const u = y < FLAME.lineY + 1 ? 0 : alongWay(x, y);
    [f.spotX[i], f.spotY[i]] = u ? placeOnWay(u + SLIPPED.ahead, (n - 1) * SLIPPED.apart) : [x + (mid() - x) * 0.3, FLAME.lineY + 4];
    b.speedMult[i] = (u ? pace(w, x, y, u) : SLIPPED.cross) / ARCHETYPES[ARCH.torchbearer].speed;
    SLIPPED.fires.forEach(([fx, fy], k) => { if (u > alongWay(fx, fy) - SLIPPED.toss) st[FS.dropped] |= 1 << k; });
    n++;
  }
  return n;
}

/** Where the fires on their trail burn now, in the world. */
export function trailFires(w: World): [number, number][] {
  const st = w.flame!.state, o = flameSite(w.def)!;
  return SLIPPED.fires.map(([x, y]): [number, number] => [o.x + x, o.y + y]).filter(([x, y], k) => (st[FS.dropped] & (1 << k)) !== 0 && surfAt(w, x, y) === SURF.fire);
}

/** The fires they dropped burn until the last of the party is past them. */
function feedFires(w: World): void {
  const b = w.bodies, st = w.flame!.state, o = flameSite(w.def)!;
  let last = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) last = Math.min(last, alongWay(b.x[s] - o.x, b.y[s] - o.y));
  SLIPPED.fires.forEach(([x, y, r], k) => {
    if (!(st[FS.dropped] & ~st[FS.passed] & (1 << k))) return;
    if (last > alongWay(x, y) + SLIPPED.past) { st[FS.passed] |= 1 << k; return; }
    const s = nearestWizard(w, o.x + x, o.y + y);
    if (s >= 0 && len(b.x[s] - o.x - x, b.y[s] - o.y - y) < SLIPPED.near) floorDisc(w, o.x + x, o.y + y, r, EL.fire, SLIPPED.burns);
  });
}

/** Each tick from the moment the wall sets off for the cart. */
export function tickSlipped(w: World): void {
  const st = w.flame!.state;
  if (st[FS.phase] !== FLAME_PHASE.done) { come(w); return; }
  if (!runOn(w) || st[FS.shut] > T(SLIPPED.held)) st[FS.dropped] |= 1 << SLIPPED.bend;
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
