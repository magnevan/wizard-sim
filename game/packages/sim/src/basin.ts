/**
 * The dry basin and its dead well (docs/campaign/canon.md): the stop after the shield fight. The academy's water is lifted
 * out of the gorge by a chain of buckets that the Water well turns, and the well has gone dark like the others.
 *
 *   WELL    a handcart burns against the well with goblins with torches round it. Hit them, shut them out with glass, or draw them off
 *           with a newer flame. The last couple come for you by themselves. Then hands on the well steady it.
 *   CALM    the cart falls to ash, whatever torchbearers are left bolt under the stranded boat, and Water reaches everybody.
 *   LESSON  the chain turns and the channel runs. The first water creeps in from under the spout; two torchbearers come out from under the
 *           boat, which they lift to look out, and shrink back from it. It waits until one has been put out by Water, or both are gone, or a while has passed.
 *   FILL    the basin fills, and takes whatever burns in it. From here on the guards' yard burns (yard-fire.ts).
 *   RUN     one that was hiding in the chain house shoots out past the well and off down the road south, dropping fires. It keeps in sight of
 *           whoever follows and can be caught. Each fire burns until the last wizard is past it.
 *   DONE    it is out, or over the guards' wall.
 *
 * Dormant until the shield fight's wall is shut and somebody comes down its ramp. The pond is a rule here, not wet floor:
 * a basin of puddle cells would cost every tick. Falls are the battery's quiet rules (battery-waves.ts tickDowned): nobody stays down.
 * The two bucket people are `apart` bodies, moved here. All of it lives in w.basin and runs inside step().
 * why: design/2026-12-23-the-fight-at-the-water-well, code/2026-12-23-the-pond-is-a-rule
 */
import { handsOn, tellMended, type Work } from './mending';
import { ARCH, ARCHETYPES } from './archetypes';
import { stride } from './battery-guard';
import { douseBlazes, kindle, MAX_BLAZES } from './blazes';
import { CELL, T } from './config';
import { EL } from './elements';
import { FLAME_PHASE, FS, beforeFreePlay, flameWon, flameOn } from './flame';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import type { Mode } from './mode';
import { OLD_STONE, onOldStone, tickOldStone } from './old-stone';
import { markerOf, type RoomDef } from './room';
import { ROUTE, grantRoute } from './route';
import { spawnAlly, spawnEnemy } from './spawn';
import { drench } from './hit';
import { cellAt, floorDisc, snuffFloor, surfAt, touchFloor } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { callYardFire } from './yard-fire';
import { EV, KIND, MAX_BODIES, MAX_SEATS, STATUS_BIT, SURF, type Basin, type World } from './world';

type Pt = readonly [number, number];

export const BASIN = {
  /** The basin's middle counted from the well, its radius to the rim, and how far out the water reaches once it is full. */
  mid: [-22, 12], rim: 17, pond: 15.6,
  /** The burning handcart, counted from the well: u of flame round its middle, and u round it that nobody walks into. */
  cart: [-2.7, 3.7], flame: 2, cartBody: 0.9,
  /** Torchbearers round it: for one wizard, and more for each past the first. */
  pack: 6, packPer: 2,
  /** With this many left, the cart no longer holds them: they go for the nearest wizard, so none is overlooked behind its fire. */
  few: 2,
  /** u from the well that X reaches, u round it that has to be clear of torchbearers, and s of hands that steady it (each wizard's count). */
  reach: 4.2, clear: 4.6, hands: 2.5,
  /** The keeper's ward stone: its middle, counted from the well (X reaches from anywhere on it). She stands on it, in nobody's way but her own (u round her), until s after the well is steady. */
  stone: [5, 5.1], keeper: [5, 4.3], keeperBody: 0.4, leaves: 2.6,
  /** She first calls with the stone's front edge within so many u south of a wizard, where their rune bar doesn't cover it; and again after s with the well clear and nobody at it. */
  heard: 9, calls: 6,
  /**
   * The fire round the well: how hot (Fire runes in it), u of bare ground round the stone, and how far out it burns at each
   * sixteenth of a turn from east by south, u from the well. It is out past X's reach all round, thick by the cart, and
   * thin where the road comes in, to the north. It licks at the stone from behind and from both sides; in front there is a way on. The well itself stands clear.
   */
  heat: 2, middle: 2.8, bare: 0.1, burns: [5.6, 5.6, 6.6, 6.2, 6.3, 6.6, 6, 5.3, 4.9, 5.1, 4.8, 5.1, 4.8, 5, 4.8, 5.2],
  /** Straw alight on the stone's far side, and a little at its front corners: where, counted from the well, and u across half of it. */
  strays: [[6.2, 2.4, 1.2], [7.6, 3.1, 1.3], [8.2, 4.6, 1.2], [8.1, 6, 1], [7.7, 7.1, 0.6], [2.6, 7.1, 0.5]],
  /** The ramp's foot, counted from the well, and how near it (or the well) a wizard wakes the place, u. */
  foot: [-35, -12], wake: 30,
  /** Small fires on the way there, counted from the well, laid again every so many s until the well is steady. */
  fires: [[-23, -6.8], [-15, -13.2]], relight: 6,
  /** u from the basin's middle within which a wizard has its water at work. */
  soakNear: 50,
  /** u from the spout, toward the basin's middle, that its stream lands: the water spreads from there. */
  lands: 4.3,
  /** s of quiet before the chain turns, s until its water is at the spout, and then u/s the first of it creeps and how far it comes before it waits. */
  calm: 4.5, channel: 2.5, creep: 0.9, holds: 3.6,
  /** s it waits for a torchbearer to be put out by Water; s the basin takes to fill, and into that the last one runs. */
  waits: 30, fill: 8, bolts: 5,
  /** The stranded boat, counted from the well; s they look out from under it first, the two that come out; and how near a wizard makes them fight, u. */
  boat: [-16, 8.5], peeks: 1.4, last: [[-15, 6.2], [-17.6, 6.8]], nerve: 5,
  /** The last one's way, counted from the well: out of the chain house's south door, between the well and the gorge, round the basin and down the road to the guards' yard. */
  way: [[9, 0.6], [7.5, 7], [1, 20], [-9, 30], [-22, 33], [-36, 29], [-73, 63], [-81, 65]] as readonly Pt[],
  /** The first legs, which it runs whatever happens; u to the nearest wizard under which it bolts, and over which it dawdles, and stops; u/s at each; and u between the fires it drops. */
  dash: 2, close: 7, far: 14, lost: 20, bolt: 6.3, run: 5.2, dawdle: 2.6, drops: 8,
  /** The fires it dropped: u across half of one, u of its way a wizard has to be past one for it to be let go, and how often they are fed, s. */
  ember: 0.8, past: 3, feed: 1,
  /** The bucket people: where they come from, where they stand and watch, and where they fetch water once there is some (counted from the well), and u/s they run. */
  hands2: [
    { from: [-33, -9], stand: [-12, -7], fetch: [-13.5, -4.6] },
    { from: [-37, -11], stand: [-15.4, -8.6], fetch: [-20, -6.6] },
  ], pace: 6.2,
} as const;

export const BASIN_PHASE = { dormant: 0, well: 1, calm: 2, lesson: 3, fill: 4, run: 5, done: 6 } as const;
/** w.basin.state slots. */
export const BA = {
  phase: 0,
  /** Ticks in this phase. */
  t: 1,
  /** Ticks of hands on the well. */
  hands: 2,
  /** 1 once a torchbearer has been put out by Water since the well was steadied. */
  learned: 3,
  /** The runner's body + 1 (0: not come yet), and the point of its way it makes for. */
  runner: 4, leg: 5,
  /** The bucket people's bodies + 1. */
  folk: 6, folk2: 7,
  /** Seats that have sent Water out since it came, a bit each. */
  cast: 8,
  /** Fires the runner has dropped, and which of them still burn, a bit each. */
  drops: 9, lit: 10,
  /** Ticks the well has been clear since anybody's hands were on it. */
  idle: 11,
} as const;
/** Fires the runner can drop. */
const DROPS = 24;
/** w.basin.at slots: how far the water has come from where the spout's stream lands, u, and where the runner dropped its fires (x, y each). */
export const BP = { front: 0, drops: 1 } as const;
/** w.basin.tag: what a torchbearer is here. */
export const BTAG = { none: 0, pack: 1, last: 2, runner: 3 } as const;

export const newBasin = (): Basin => ({ state: new Int32Array(12), at: new Float64Array(BP.drops + 2 * DROPS), tag: new Uint8Array(MAX_BODIES) });

export interface BasinSite { readonly well: Pt; readonly spout: Pt; readonly mid: Pt; readonly lands: Pt }
let siteDef: RoomDef | undefined, site: BasinSite | undefined;
/** This room's basin, or undefined where it has none. */
export function basinSite(def: RoomDef): BasinSite | undefined {
  if (def === siteDef) return site;
  const well = markerOf(def, 'water-well'), spout = markerOf(def, 'basin-spout');
  siteDef = def;
  if (!well || !spout) return (site = undefined);
  const mid: Pt = [well.x + BASIN.mid[0], well.y + BASIN.mid[1]], dx = mid[0] - spout.x, dy = mid[1] - spout.y, l = len(dx, dy);
  return (site = { well: [well.x, well.y], spout: [spout.x, spout.y], mid, lands: [spout.x + (dx / l) * BASIN.lands, spout.y + (dy / l) * BASIN.lands] });
}
/** A place counted from the well, in the world. */
export function byWell(w: World, [x, y]: Pt): [number, number] { const o = basinSite(w.def)!.well; return [o[0] + x, o[1] + y]; }

export const basinPhase = (w: World): number => (w.basin ? w.basin.state[BA.phase] : BASIN_PHASE.dormant);
export const basinTicks = (w: World): number => w.basin!.state[BA.t];
/** How full the basin is, 0 to 1. */
export function basinLevel(w: World): number {
  const p = basinPhase(w);
  return p < BASIN_PHASE.fill ? 0 : p > BASIN_PHASE.fill ? 1 : Math.min(1, basinTicks(w) / T(BASIN.fill));
}
/** Is (x, y) under the water that has come in so far? */
export function inPond(w: World, x: number, y: number): boolean {
  const o = basinSite(w.def), front = w.basin?.at[BP.front] ?? 0;
  return !!o && front > 0 && len(x - o.mid[0], y - o.mid[1]) < BASIN.pond && len(x - o.lands[0], y - o.lands[1]) < front;
}

const up = (w: World, s: number): boolean => w.seats.active[s] !== 0 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
/** u from (x, y) to the nearest wizard who is up. */
function nearestWizard(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (up(w, s)) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}
const isTorchbearer = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.torchbearer && w.bodies.hp[i] > 0;

/** Is the well free to steady: no torchbearer near it, or round the cart, which reaches a little further? */
export function basinWellClear(w: World): boolean {
  const [x, y] = basinSite(w.def)!.well, [cx, cy] = byWell(w, BASIN.cart), b = w.bodies, round = BASIN.flame + ARCHETYPES[ARCH.torchbearer].lured!.ring + 0.7;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isTorchbearer(w, i) && (len(b.x[i] - x, b.y[i] - y) < BASIN.clear || len(b.x[i] - cx, b.y[i] - cy) < round)) return false;
  return true;
}
/** Is wizard i near enough to the well for X, or on the keeper's stone? */
export function atBasinWell(w: World, i: number): boolean {
  const [x, y] = basinSite(w.def)!.well, b = w.bodies;
  return len(b.x[i] - x, b.y[i] - y) <= BASIN.reach || onKeepersStone(w, b.x[i], b.y[i]);
}
/** Is (x, y) on the keeper's stone? */
export const onKeepersStone = (w: World, x: number, y: number): boolean => !!w.basin && onOldStone(x, y, byWell(w, BASIN.stone));
/** Has the Shield well been mended, and the keeper's stone with it? */
export const basinStoneLit = (w: World): boolean => flameOn(w) && w.flame!.state[FS.phase] !== FLAME_PHASE.well;
/** The runner's body, or -1. */
export function basinRunner(w: World): number {
  const i = (w.basin?.state[BA.runner] ?? 0) - 1;
  return i >= 0 && isTorchbearer(w, i) && w.basin!.tag[i] === BTAG.runner ? i : -1;
}
/** Bucket person n's body, or -1. */
export function bucketHand(w: World, n: number): number {
  const i = (w.basin?.state[BA.folk + n] ?? 0) - 1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.actor ? i : -1;
}
/** Which bucket person body i is, or -1. */
export function bucketHandOf(w: World, i: number): number {
  for (let n = 0; n < BASIN.hands2.length; n++) if (w.basin && bucketHand(w, n) === i) return n;
  return -1;
}

function go(w: World, phase: number): void { w.basin!.state[BA.phase] = phase; w.basin!.state[BA.t] = 0; }

function torchbearer(w: World, tag: number, x: number, y: number): number {
  const i = spawnEnemy(w, ARCH.torchbearer, x, y);
  if (i >= 0) w.basin!.tag[i] = tag;
  return i;
}

/** The way from the well to the cart and on, turns. */
const AWAY = atan2Turns(BASIN.cart[1], BASIN.cart[0]);
/** Whose flame the cart's is in the blazes: nobody's. */
const CART_FIRE = MAX_BODIES;
/** Other flames can push the cart's out of the short list while it still burns: back it goes. */
function keepLit(w: World): void {
  for (let k = 0; k < MAX_BLAZES; k++) if (w.blazes.src[k] === CART_FIRE && w.blazes.until[k] > w.clock[0]) return;
  kindle(w, ...byWell(w, BASIN.cart), BASIN.flame, 3600, { src: CART_FIRE });
}

/** Does the flame in slot k draw torchbearer i? The cart's lets go of the last few of its pack. */
function draws(w: World, i: number, k: number): boolean {
  if (w.blazes.src[k] !== CART_FIRE || w.basin!.tag[i] !== BTAG.pack) return true;
  let n = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (w.basin!.tag[j] === BTAG.pack && isTorchbearer(w, j)) n++;
  return n > BASIN.few;
}

/** The cart alight and the pack round it, and the bucket people on their way there. */
function lay(w: World): void {
  const st = w.basin!.state, [cx, cy] = byWell(w, BASIN.cart);
  let n = BASIN.pack - BASIN.packPer;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n += BASIN.packPer;
  kindle(w, cx, cy, BASIN.flame, 3600, { src: CART_FIRE });
  for (let k = 0; k < n; k++) {
    // on the side away from the well, which is in the way
    const r = BASIN.flame + ARCHETYPES[ARCH.torchbearer].lured!.ring + (k & 1) * 0.5, a = AWAY + ((k + 0.5) / n - 0.5) * 0.56;
    torchbearer(w, BTAG.pack, cx + r * cosTurns(a), cy + r * sinTurns(a));
  }
  BASIN.hands2.forEach((h, k) => { st[BA.folk + k] = spawnAlly(w, ARCH.actor, ...byWell(w, h.from), { face: 0 }) + 1; });
  go(w, BASIN_PHASE.well);
}

/** Does the ground at (x, y), counted from the well, burn while the well is dead? */
function straw(x: number, y: number): boolean {
  if (Math.abs(x - BASIN.stone[0]) < OLD_STONE.w / 2 + BASIN.bare && Math.abs(y - BASIN.stone[1]) < OLD_STONE.d / 2 + BASIN.bare) return false;
  for (const [sx, sy, r] of BASIN.strays) if (len(x - sx, y - sy) < r) return true;
  const l = len(x, y);
  if (l < BASIN.middle) return false;
  const n = BASIN.burns.length, a = (atan2Turns(y, x) + 1) * n, k = Math.floor(a);
  return l < BASIN.burns[k % n] + (BASIN.burns[(k + 1) % n] - BASIN.burns[k % n]) * (a - k);
}
/** The straw off the handcart burns all round the well, and catches again where it has been put out. */
function burnRound(w: World): void {
  const [ox, oy] = basinSite(w.def)!.well, r = 10;
  for (let y = -r; y <= r; y += CELL) for (let x = -r; x <= r; x += CELL) if (straw(x, y)) touchFloor(w, cellAt(w, ox + x, oy + y), EL.fire, 1, BASIN.heat);
}

/** Is it time: the shield fight's wall is shut, and a wizard is at its ramp's foot or by the well? */
function wakes(w: World): boolean {
  if (!flameOn(w) || w.flame!.state[FS.phase] !== FLAME_PHASE.done) return false;
  return Math.min(nearestWizard(w, ...byWell(w, BASIN.foot)), nearestWizard(w, ...byWell(w, [0, 0]))) < BASIN.wake;
}

/** The well is steady: the fires by it go out, Water is the party's. Whoever is alight burns down, but never to the ground: they have done it. */
function mend(w: World): void {
  const o = basinSite(w.def)!, [x, y] = o.well;
  tellMended(w, x, y, EL.water);
  douseBlazes(w, x, y, 14);
  snuffFloor(w, x, y, 14);
  for (let s = 0; s < MAX_SEATS; s++) w.bodies.burnPool[s] = Math.min(w.bodies.burnPool[s], Math.max(0, w.bodies.hp[s] - 1));
  grantRoute(w, EL.water, ROUTE.water);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: 1, look: EL.water, ev: EV.infuse, text: 'water' });
  go(w, BASIN_PHASE.calm);
}

/** X, held: steadies the well once it is clear. */
function press(w: World, inputs: readonly PlayerInput[]): void {
  const st = w.basin!.state;
  if (st[BA.phase] !== BASIN_PHASE.well) return;
  let hands = 0;
  for (let i = 0; i < MAX_SEATS; i++) if (inputs[i] && up(w, i) && inputs[i].buttons & BTN.use && atBasinWell(w, i) && basinWellClear(w)) hands++;
  if (hands) st[BA.idle] = 0;
  st[BA.hands] = handsOn(w, st[BA.hands], hands);
  if (st[BA.hands] >= T(BASIN.hands)) mend(w);
}
/** Wizard i's work at the well (mending.ts). */
export function basinWork(w: World, i: number): Work | null {
  if (!w.basin || w.basin.state[BA.phase] !== BASIN_PHASE.well || !up(w, i) || !atBasinWell(w, i) || !basinWellClear(w)) return null;
  const [x, y] = basinSite(w.def)!.well;
  return { x, y, el: EL.water, k: Math.min(1, w.basin.state[BA.hands] / T(BASIN.hands)) };
}

/** The pond puts out what burns in it: torchbearers, floors, whatever draws them; a wizard's own burning too. */
function soak(w: World): void {
  const b = w.bodies, d = w.dims, l = w.live;
  if (w.basin!.at[BP.front] <= 0 || nearestWizard(w, ...basinSite(w.def)!.mid) > BASIN.soakNear) return;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none || !inPond(w, b.x[i], b.y[i])) continue;
    if (isTorchbearer(w, i)) drench(w, i);
    b.burn[i] = b.burnPool[i] = 0;
  }
  for (let n = 0; n < l.n; n++) {
    const c = l.cells[n];
    if (w.surf.kind[c] === SURF.fire && inPond(w, ((c % d.gw) + 0.5) * CELL - d.w / 2, (Math.floor(c / d.gw) + 0.5) * CELL - d.h / 2)) { w.surf.kind[c] = SURF.none; w.surf.life[c] = w.surf.heat[c] = 0; }
  }
  for (let k = 0; k < MAX_BLAZES; k++) if (inPond(w, w.blazes.x[k], w.blazes.y[k])) w.blazes.until[k] = 0;
}

/** The runner's next step of its way, and its pace: in sight of whoever follows, never quite caught by walking alone. */
function runOn(w: World): void {
  const g = w.basin!, st = g.state, b = w.bodies, i = basinRunner(w);
  if (i < 0) { go(w, BASIN_PHASE.done); return; }
  const [x, y] = byWell(w, BASIN.way[st[BA.leg]]), a = ARCHETYPES[ARCH.torchbearer].speed;
  if (len(x - b.x[i], y - b.y[i]) < 0.9 && ++st[BA.leg] >= BASIN.way.length) {
    b.kind[i] = KIND.none; g.tag[i] = BTAG.none;
    go(w, BASIN_PHASE.done);
    return;
  }
  // (it waits for whoever is behind it, not for a party that has gone ahead)
  const near = nearestWizard(w, b.x[i], b.y[i]), d = near >= BASIN.close && passed(w, b.x[i], b.y[i]) ? BASIN.close : near, leg = st[BA.leg];
  const pace = leg <= BASIN.dash || leg === BASIN.way.length - 1 || d < BASIN.close ? BASIN.bolt : d < BASIN.far ? BASIN.run : d < BASIN.lost ? BASIN.dawdle : 0;
  b.speedMult[i] = pace / a;
  const n = st[BA.drops], [fx, fy] = n ? [g.at[BP.drops + 2 * n - 2], g.at[BP.drops + 2 * n - 1]] : byWell(w, BASIN.way[0]);
  if (leg > 1 && n < DROPS && len(b.x[i] - fx, b.y[i] - fy) >= BASIN.drops) {
    g.at[BP.drops + 2 * n] = b.x[i]; g.at[BP.drops + 2 * n + 1] = b.y[i];
    st[BA.drops]++; st[BA.lit] |= 1 << n;
    floorDisc(w, b.x[i], b.y[i], BASIN.ember, EL.fire);
  }
}

/** How far along the runner's way (x, y) is, u: at the point of it that is nearest. */
function along(w: World, x: number, y: number): number {
  let best = Infinity, at = 0, sum = 0;
  for (let k = 1; k < BASIN.way.length; k++) {
    const [ax, ay] = byWell(w, BASIN.way[k - 1]), [bx, by] = byWell(w, BASIN.way[k]), l = len(bx - ax, by - ay);
    const f = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (l * l))), d = len(x - ax - f * (bx - ax), y - ay - f * (by - ay));
    if (d < best) { best = d; at = sum + f * l; }
    sum += l;
  }
  return at;
}

/** Is any wizard who is up further along the runner's way than (x, y)? */
function passed(w: World, x: number, y: number): boolean {
  const here = along(w, x, y) + BASIN.past;
  for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && along(w, w.bodies.x[s], w.bodies.y[s]) > here) return true;
  return false;
}

/** The fires the runner dropped are fed until every wizard, fallen ones too, is past them, or somebody has put them out. */
function feed(w: World): void {
  const st = w.basin!.state, at = w.basin!.at, b = w.bodies;
  if (!st[BA.lit] || w.clock[0] % T(BASIN.feed)) return;
  let last = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) last = Math.min(last, along(w, b.x[s], b.y[s]));
  for (let n = 0; n < st[BA.drops]; n++) {
    if (!(st[BA.lit] & (1 << n))) continue;
    const x = at[BP.drops + 2 * n], y = at[BP.drops + 2 * n + 1];
    if (surfAt(w, x, y) !== SURF.fire || along(w, x, y) + BASIN.past < last) st[BA.lit] &= ~(1 << n);
    else floorDisc(w, x, y, BASIN.ember, EL.fire);
  }
}

/** Body n of the bucket people goes where it belongs now. */
function walkFolk(w: World): void {
  const b = w.bodies, p = basinPhase(w);
  BASIN.hands2.forEach((h, n) => {
    const i = bucketHand(w, n);
    if (i < 0 || !stride(w, i, ...byWell(w, p >= BASIN_PHASE.run ? h.fetch : h.stand), 0, BASIN.pace)) return;
    // they watch the cart, then the water
    const [x, y] = p === BASIN_PHASE.well ? byWell(w, BASIN.cart) : basinSite(w.def)!.mid;
    b.face[i] = atan2Turns(y - b.y[i], x - b.x[i]);
  });
}

/** Nobody walks through what stands at `at` (counted from the well), `body` u round. */
function keepOff(w: World, at: Pt, body: number): void {
  const b = w.bodies, [x, y] = byWell(w, at);
  for (let s = 0; s < MAX_SEATS; s++) {
    const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy), r = body + b.r[s];
    if (b.kind[s] !== KIND.wizard || d >= r || d < 1e-6) continue;
    b.x[s] = x + (dx / d) * r; b.y[s] = y + (dy / d) * r;
  }
}

export function tickBasin(w: World): void {
  const g = w.basin!, st = g.state, at = g.at, b = w.bodies;
  tickOldStone(w, byWell(w, BASIN.stone), basinStoneLit(w));
  if (st[BA.phase] === BASIN_PHASE.dormant) { if (wakes(w)) lay(w); return; }
  const t = ++st[BA.t];
  walkFolk(w);
  soak(w);
  feed(w);
  switch (st[BA.phase]) {
    case BASIN_PHASE.well:
      if (t % T(BASIN.relight) === 1) { for (const f of BASIN.fires) floorDisc(w, ...byWell(w, f), 0.8, EL.fire); burnRound(w); }
      if (!basinWellClear(w)) st[BA.idle] = 0;
      else st[BA.idle]++;
      keepOff(w, BASIN.cart, BASIN.cartBody);
      keepOff(w, BASIN.keeper, BASIN.keeperBody);
      keepLit(w);
      return;
    case BASIN_PHASE.calm: {
      if (t < T(BASIN.leaves)) keepOff(w, BASIN.keeper, BASIN.keeperBody);
      const [x, y] = byWell(w, BASIN.boat);
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (g.tag[i] === BTAG.pack && b.kind[i] === KIND.enemy && len(b.x[i] - x, b.y[i] - y) < 1.2) { b.kind[i] = KIND.none; g.tag[i] = BTAG.none; }
      if (t < T(BASIN.calm)) return;
      // (one still on its way there is one of the last)
      let left = 0;
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (g.tag[i] === BTAG.pack && isTorchbearer(w, i)) { if (left < BASIN.last.length) { g.tag[i] = BTAG.last; left++; } else { b.kind[i] = KIND.none; g.tag[i] = BTAG.none; } }
      for (; left < BASIN.last.length; left++) torchbearer(w, BTAG.last, x + left - 0.5, y);
      go(w, BASIN_PHASE.lesson);
      return;
    }
    case BASIN_PHASE.lesson: {
      if (t > T(BASIN.channel)) at[BP.front] = Math.min(BASIN.holds, at[BP.front] + BASIN.creep / 60);
      if (t < T(BASIN.peeks)) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (g.tag[i] === BTAG.last && isTorchbearer(w, i)) lookOut(w, i);
      let left = false;
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) left ||= g.tag[i] === BTAG.last && isTorchbearer(w, i);
      if (at[BP.front] >= BASIN.holds && (st[BA.learned] || !left || t > T(BASIN.waits))) { go(w, BASIN_PHASE.fill); callYardFire(w); }
      return;
    }
    case BASIN_PHASE.fill:
      at[BP.front] += (2 * BASIN.pond - BASIN.holds) / T(BASIN.fill);
      if (t === T(BASIN.bolts)) {
        const [x, y] = byWell(w, BASIN.way[0]);
        st[BA.runner] = torchbearer(w, BTAG.runner, x, y) + 1;
        st[BA.leg] = 1;
      }
      if (t > T(BASIN.bolts) && basinRunner(w) >= 0) runOn(w);
      if (st[BA.phase] === BASIN_PHASE.fill && t >= T(BASIN.fill)) { at[BP.front] = 3 * BASIN.pond; go(w, BASIN_PHASE.run); }
      return;
    case BASIN_PHASE.run: runOn(w);
  }
}

/** One under the boat looks at the nearest wizard. */
function lookOut(w: World, i: number): void {
  const b = w.bodies;
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    const l = up(w, s) ? len(b.x[s] - b.x[i], b.y[s] - b.y[i]) : Infinity;
    if (l < d) { d = l; b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]); }
  }
}

/** Where a torchbearer of the basin's goes, when it isn't its own master: under the boat, back from the water, down the road. */
function basinRest(w: World, i: number): [number, number] | undefined {
  const g = w.basin!, b = w.bodies, p = g.state[BA.phase];
  if (g.tag[i] === BTAG.pack) return p === BASIN_PHASE.calm ? byWell(w, BASIN.boat) : undefined;
  if (g.tag[i] === BTAG.runner) return byWell(w, BASIN.way[g.state[BA.leg]]);
  if (g.tag[i] !== BTAG.last || p !== BASIN_PHASE.lesson || b.lastHit[i] > 0) return undefined;
  let n = 0;
  for (let j = MAX_SEATS; j < i; j++) if (g.tag[j] === BTAG.last) n++;
  if (g.state[BA.t] < T(BASIN.peeks)) return byWell(w, [BASIN.boat[0] + (n ? 1.1 : -1.1), BASIN.boat[1]]);
  if (nearestWizard(w, b.x[i], b.y[i]) < BASIN.nerve) return undefined;
  return byWell(w, BASIN.last[n % BASIN.last.length]);
}

/** Last in the tick: has Water put one out, and who has sent Water out? */
function learn(w: World): void {
  const st = w.basin!.state;
  if (st[BA.phase] < BASIN_PHASE.calm) return;
  for (const e of w.events) {
    if (e.ev === EV.death && e.look === ARCH.torchbearer && (e.el === EL.water || ((e.status ?? 0) & STATUS_BIT.wet))) st[BA.learned] = 1;
    if (e.kind === 'cast' && e.look === EL.water && e.who >= 0 && e.who < MAX_SEATS) st[BA.cast] |= 1 << e.who;
  }
}

/** The stop long over, for a start past it: the basin is full. */
export function basinFull(w: World): void {
  if (!w.basin) return;
  go(w, BASIN_PHASE.done);
  w.basin.at[BP.front] = 3 * BASIN.pond;
}

/** The dry basin, over the opening's own rules. */
export function withBasin(m: Mode): Mode {
  const mine = (w: World): boolean => basinPhase(w) !== BASIN_PHASE.dormant;
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.flame && basinSite(w.def)) w.basin = newBasin(); },
    press: (w, inputs) => { m.press?.(w, inputs); if (mine(w)) press(w, inputs); },
    director: (w) => { m.director(w); if (w.basin) tickBasin(w); },
    late: (w) => { m.late?.(w); if (mine(w)) learn(w); },
    struck: (w, src, t, o) => (mine(w) && bucketHandOf(w, t) >= 0 ? 'skip' : m.struck?.(w, src, t, o)),
    enemies: { ...m.enemies, draws: (w, i, k) => (!mine(w) || draws(w, i, k)) && (m.enemies?.draws?.(w, i, k) ?? true), restAt: (w, i) => (mine(w) ? basinRest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.basin ? [w.basin] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.basin) w.basin.tag[i] = 0; },
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'water', name: 'The dry basin: the dead well below the wall', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'shield')?.apply(w);
      if (!w.flame || !w.basin) return;
      flameWon(w);
      const b = w.bodies, [x, y] = byWell(w, BASIN.foot);
      for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { b.x[i] = x + (i & 1) * 2; b.y[i] = y - 3 - (i >> 1) * 2; }
    } }),
  };
}
