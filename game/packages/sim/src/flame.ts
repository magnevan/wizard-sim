/**
 * The shield fight: is your own glass the easy way to cross open ground under volleys, and then to guard a fire? The
 * opening plays it at its dark pylon, past the bridge (withFlame), and a grey room (`#flame`) by itself.
 *
 *   WELL  the academy's glass stands closed from the east edge to the first pylon. Under that pylon is the small well
 *         that feeds the next stretch, with goblins at it. Clear them, X steadies it, and Shield is the party's.
 *   CART  the glass runs west and stops short: a log cart fills the only causeway over the ditch outside the line.
 *         Archers on the ditch's far bank loose together over the whole open stretch, again and again, until a wizard is
 *         at the cart. Once it burns, goblins come over the causeway to stamp the fire out.
 *   DONE  the cart is ash and the glass is closed. X starts over.
 *
 * Every place here is counted from the site's origin (flameSite). In the opening the fight lies dormant until the battery's
 * glass has come back and somebody comes near. There two goblins haul on ropes tied to the pylon's arms, the well takes
 * hands held on it, and the pylon's own glass closes first and waits for somebody to try their Shield (resting).
 * The battery's falls count there too, one owner at a time (flameOn; battery-waves.ts tickDowned stands aside).
 *
 * The cart is a few passive bodies that only Fire touches (ARCH.heap), so every spell that carries Fire lights or feeds
 * it. What has burned stays burned. All of it lives in w.flame and runs inside step().
 * why: code/2026-12-22-flame-grey, code/2026-12-22-flame-volleys, code/2026-12-23-flame-in-the-opening
 */
import { canWork, handsAt, handsOn, tellMended, type Work } from './mending';
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { CELL, GEAR, STRUCT, T } from './config';
import { glassBack, glassRunning } from './battery-glass';
import { glassAtEnd } from './battery-waves';
import { hitEvent } from './payload';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { HIT_KIND, applyHit, setHitKind } from './hit';
import type { PlayerInput } from './input';
import type { Checkpoint, Mode } from './mode';
import { BTN } from './input';
import { getUp } from './rally';
import { markerOf, type RoomDef } from './room';
import { onScreen } from './patients';
import { allDown, forgetFalls, risesAlone, tickSink } from './sink';
import { ROUTE, grantRoute } from './route';
import { spawnAlly, spawnEnemy } from './spawn';
import { isTorchbearer, newsBody, waitsForFire, newsPost, tickSlipped } from './slipped';
import { metInFight } from './fighting';
import { damageWall, drainShield, isField, rayHitsSeg, segLen } from './walls';
import { atan2Turns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, PHASE, SURF, TERRAIN, WARD, concMax, newSinks, runeMax, sinkOf, type Flame, type World } from './world';

export const FLAME = {
  /** The line's y, and the pylons' x from the east end: the well is by the first, the glass stops at the second, the cart lies between the last two. */
  lineY: 0, pylons: [24, 6, -24, -32],
  /** The first pylon's well, u from it that X reaches, u round it that nobody walks into while its shields lie open and once they have closed, u round it that has to be clear of goblins, and the goblins at it (one more a wizard past the first). */
  well: [21, 4.4], wellReach: 4.5, wellBody: [2.85, 2.05], wellClear: 7, haulers: 3,
  /** In the opening: s of hands on the well that steady it (each wizard's count), s of quiet at most behind this pylon's own glass before the wall runs on (sooner once somebody has put up a shield, but not before Shield has landed), and how near a goblin on a rope lets a wizard come, u. */
  hands: 2.5, calm: 10, landed: 3, nerve: 5,
  /** u/s the glass runs west once the well is steady. */
  glassPace: 7,
  /** Volleys: ranks of arrows in one, s over which they land, damage each, s from the shout to the first rank (longer for the first volley), and s from one volley's shout to the next: the last rank lands 2.5 s before the next shout, enough to cross half the field. why: design/2026-12-25-arrow-field-leaves-time-to-run */
  ranks: 4, rankSpan: 1, arrow: 14, warn: 1.7, firstWarn: 1.9, volleyEvery: 5.2, firstEvery: 5.4,
  /** s of clear ground that have to be left for the words to say run. */
  run: 1.5,
  /** The very first volley is a warning, once: called as a wizard comes this near (x), before they are out in the open, it lands in front of the glass's end (x from and to, and how far south), with this many s from its first arrow to its last. No other is called till it is down. */
  warnFrom: 18, warnOn: [0.5, 5], warnDeep: 7, warnSpan: 0.5,
  /** The share of an arrow that gets through a ward on yourself: the rest glances off. You reach the cart alive but hurt, where glass brings you there whole. */
  warded: 0.7,
  /** The open stretch the arrows land on, x from and to: past it the cart is cover. */
  stretch: [-22, 5],
  /** u south of a pane it shelters from falling arrows, u past its ends, and Concentration each rank takes from the owner of a pane it lands on. */
  shade: 4, shadeEnd: 0.35, rankDrain: 3,
  /** u in front of an archer within which a pane stops what they loose; one volley from there breaks it. */
  muzzle: 4.5,
  /** s after one falls that others run in from the trees to the empty places, while no wizard has been at the cart or on the far bank. */
  relief: 4,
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
  archers: [[-20.2, -11.4], [-18.3, -12.9], [-12.6, -12.4], [-11, -11.2], [-9.1, -12.8], [-1.6, -11.9]],
  /** The one guard: where he starts, where he holds the cart's east end (clear of its fire), where he waits once the wall is shut (in the opening), and u behind the wizard ahead he keeps. */
  guard: [25, 7], guardPost: [-20.5, 2.6], after: [-19, 4], behind: 1.4,
  /** With nothing left he sits down, out of the fight, until healed to this share of his health; s he takes to get up; and s until he asks for it, and asks again. */
  mended: 0.4, rises: 0.6, asks: 1.2, asksAgain: 12,
  /** u from the burning cart within which he goes for nobody. */
  scorch: 1.2,
  /** u from the cart's middle, along the line, at which a wizard has it in their picture (the view pulls out for it there: flame-lead.ts), and s of that before he shouts about it. After `goesOn` s with nobody that near he walks on to the glass's end. */
  sight: 42, seen: 1.5, goesOn: 4,
  /** How far north of the line a goblin may be for the guard to go for it, u. */
  guardReach: 3,
  /** How near the line a wizard gets at the cart: it fills the causeway. */
  cartEdge: 1.4,
  /** Where the party starts over once the well is mended. */
  retry: [[10, 5], [12, 5], [10, 7], [12, 7]],
  /** s with everyone down before the step starts again. */
  again: 2.5,
  /** The share of health the fallen get up with when the well is mended, and when the wall shuts. */
  closedHp: 0.5,
  /** u south of the line the arrows reach. */
  deep: 32,
  /** In the opening: how near the dark pylon a wizard wakes it, how far west of the origin the glass runs once it shuts, u/s it runs there, s of the cart's run onto the road before the glass stops, from how far north, and how many times their pace its two pushers run. */
  wake: 34, shut: -82, shutPace: 14, cartRun: 3.2, cartFrom: 16, push: 2,
  /** The log road up from the line, in the opening: u to each side of its middle kept to by those who make off, and how far north rock stands beside it; and the share of a pane in their way one blow takes off. */
  road: 3, roadTop: -9.5, breakOut: 0.34,
} as const;

/** Where a room has this fight. */
export interface FlameSite {
  /** What the places in FLAME count from. */
  readonly x: number; readonly y: number;
  /** The first pylon's x and its well, counted from there; and where the standing glass ends, which the new one runs on from. */
  readonly pylon: number; readonly well: readonly [number, number]; readonly from: number;
  /** The grey room itself, all of which is the fight's. */
  readonly grey: boolean;
}
const GREY: FlameSite = { x: 0, y: 0, pylon: FLAME.pylons[0], well: FLAME.well, from: FLAME.pylons[0], grey: true };
let siteDef: RoomDef | undefined, site: FlameSite | undefined;
/** This room's fight, or undefined where it has none. */
export function flameSite(def: RoomDef): FlameSite | undefined {
  if (def === siteDef) return site;
  const halt = markerOf(def, 'glass-halt'), dark = markerOf(def, 'dark-pylon'), end = markerOf(def, 'glass-end');
  siteDef = def;
  if (def.id === 'flame') return (site = GREY);
  if (!halt || !dark || !end) return (site = undefined);
  const x = halt.x - FLAME.pylons[1];
  return (site = { x, y: halt.y, pylon: dark.x - x, well: [dark.x - x - 2, 4.4], from: end.x - x, grey: false });
}
const at = (w: World): FlameSite => flameSite(w.def)!;
/** A world place, counted from the site's origin. */
const X = (w: World, x: number): number => x - at(w).x;
const Y = (w: World, y: number): number => y - at(w).y;
/** Is the fight under way, or over: its pieces are laid? */
export const flameOn = (w: World): boolean => !!w.flame && w.flame.state[FS.on] === 1;
/** Is seat i where the fight is (somebody may leave it unfinished and walk back over the bridge)? */
export function atFlame(w: World, i: number): boolean {
  const o = at(w), x = X(w, w.bodies.x[i]);
  return o.grey || (x > CART[0] - 40 && x < o.pylon + 30 && Math.abs(Y(w, w.bodies.y[i])) < 45);
}
/** Is it being fought, with anybody there: downed wizards and starting over are its business, not the battery's? */
export function flameFought(w: World): boolean {
  if (!flameOn(w) || w.flame!.state[FS.phase] === FLAME_PHASE.done) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && atFlame(w, s)) return true;
  return false;
}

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
  /** 1 once the fight's pieces are laid. */
  on: 10,
  /** The wall slots of the closed glass and the running one, plus one (0: none yet). */
  glassA: 11, glassB: 12,
  /** Ticks an archer's place has stood empty, and 1 once a wizard has been across: nobody runs in any more. */
  empty: 13, crossed: 14,
  /** Ticks since the wall began to shut. */
  shut: 15,
  /** 1 once the cart's pushers have come. */
  pushed: 16,
  /** Ticks of hands on the well, and since it was steadied (the opening's quiet). */
  hands: 17, calm: 18,
  /** Seats whose own pane has caught a volley, a bit each: they know. */
  caught: 19,
  /** Ticks since goblins first came for the fire. */
  came: 20,
  /** Ticks since the warning volley was called (0: not yet). */
  warning: 21,
  /** Ticks the guard has sat hurt, and those he still needs to get up. */
  sat: 22, rising: 23,
  /** Ticks since the wall stopped at the cart, and of them those with a wizard near who isn't casting: the cart is in their picture. */
  stopped: 24, sight: 25,
  /** What gets in (slipped.ts): the fires they have dropped and those everybody is past, a bit each, 1 once they have come to the cart, and ticks since the young guard set off with the news. */
  dropped: 26, passed: 29, drawn: 27, news: 28,
} as const;
const FS_LEN = 30;
/** w.flame.wedge: the cart. */
export const FW = { burned: 0, lit: 1, stamp: 2, feedT: 3 } as const;
/** w.flame.tag: what a body is here. */
export const FTAG = { none: 0, heap: 1, stamper: 2, angry: 3, archer: 4, guard: 5, hauler: 6, pusher: 7, roped: 8, slipped: 9, late: 10, news: 11 } as const;

/** The cart's bodies, and where it lies (its ends' x). */
const PIECES = 4;
export const CART: readonly [number, number] = [FLAME.pylons[3], FLAME.pylons[2]];
const CART_MID = (CART[0] + CART[1]) / 2;

export const newFlame = (): Flame => ({
  state: new Int32Array(FS_LEN), wedge: new Float64Array(4), tag: new Uint8Array(MAX_BODIES),
  spotX: new Float64Array(MAX_BODIES), spotY: new Float64Array(MAX_BODIES),
  cracks: new Float64Array(MAX_WALLS), crackBorn: new Float64Array(MAX_WALLS), ...newSinks(),
});

const note = (w: World, text: string, x: number, y: number): void => { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: -1, x: at(w).x + x, y: at(w).y + y, ev: EV.wiped, text }); };

const wizards = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };

/** A stretch of closed glass (0: what stands, 1: what runs), from x1 east to x2: the place's own field, which nothing wears down. */
function closeGlass(w: World, n: 0 | 1, x1: number, x2: number): void {
  const wl = w.walls, st = w.flame!.state, own = n ? FS.glassB : FS.glassA, o = at(w);
  if (!st[own]) {
    // (the opening's wall slots hold the battery's glass and whatever the party has standing)
    const free = o.grey ? n : wl.type.lastIndexOf(WALL.none);
    st[own] = (free < 0 ? MAX_WALLS - 1 : free) + 1;
  }
  const k = st[own] - 1;
  wl.type[k] = WALL.barrier; wl.owner[k] = TERRAIN; wl.born[k] = 0;
  wl.x1[k] = o.x + x1; wl.x2[k] = o.x + x2; wl.y1[k] = wl.y2[k] = o.y + FLAME.lineY;
  wl.hp[k] = wl.maxHp[k] = 100; wl.charge[k] = 0;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  wl.els[k * N_EL + EL.shield - 1] = 1;
}

function body(w: World, i: number, tag: number, x: number, y: number): number {
  if (i >= 0) { const f = w.flame!; f.tag[i] = tag; f.spotX[i] = x; f.spotY[i] = y; }
  return i;
}
/** spawnEnemy, at a place counted from the site's origin. */
const enemyAt = (w: World, arch: number, x: number, y: number, o: Parameters<typeof spawnEnemy>[4] = {}): number => spawnEnemy(w, arch, at(w).x + x, at(w).y + y, o);

/** Where the shut wall ends, x: the grey room's edge, or as far as the opening's line goes. */
const shutAt = (w: World): number => (at(w).grey ? -w.dims.w / 2 : FLAME.shut);
/** The west end of the running glass, x. */
export const glassEnd = (w: World): number => w.flame!.state[FS.phase] === FLAME_PHASE.done ? Math.max(shutAt(w), FLAME.pylons[1] - (FLAME.shutPace * w.flame!.state[FS.shut]) / 60) : Math.max(FLAME.pylons[1], at(w).from - (FLAME.glassPace * w.flame!.state[FS.glass]) / 60);
/** Ticks the opening's wall has stood shut from end to end; under 0 before that. */
export const wallShut = (w: World): number => (w.flame!.state[FS.phase] === FLAME_PHASE.done ? w.flame!.state[FS.shut] - T((FLAME.pylons[1] - shutAt(w)) / FLAME.shutPace) : -1);
/** The glass has run as far as it can. */
export const glassStopped = (w: World): boolean => w.flame!.state[FS.phase] === FLAME_PHASE.cart && glassEnd(w) <= FLAME.pylons[1];

/** How far north of its place the cart still is, u, as it runs onto the road in front of the glass; undefined before it comes. */
export function cartComing(w: World): number | undefined {
  if (at(w).grey || w.flame!.state[FS.phase] === FLAME_PHASE.done || glassStopped(w)) return 0;
  if (w.flame!.state[FS.phase] === FLAME_PHASE.well) return undefined;
  const left = (glassEnd(w) - FLAME.pylons[1]) / FLAME.glassPace / FLAME.cartRun;
  return left >= 1 ? undefined : left * FLAME.cartFrom;
}

/** The cart's bodies, on the road. */
function layCart(w: World): void {
  const each = (CART[1] - CART[0]) / PIECES;
  for (let p = 0; p < PIECES; p++) body(w, enemyAt(w, ARCH.heap, CART[0] + each * (p + 0.5), FLAME.lineY), FTAG.heap, 0, 0);
}

/** The fight as it starts: the goblins at the well and the guard; in the grey room the first glass and the cart too. */
export function layFlame(w: World): void {
  const o = at(w);
  w.flame!.state[FS.on] = 1;
  if (o.grey) {
    grantRoute(w, EL.life, ROUTE.life);
    grantRoute(w, EL.fire, ROUTE.fire);
    closeGlass(w, 0, FLAME.pylons[0], w.dims.w / 2);
    layCart(w);
    w.enc.state[0] = 1; // a fight is on: the downed stay down (sink.ts)
  }
  haulers(w);
  guard(w, o.well[0] + 4, FLAME.guard[1]);
  w.flame!.state[FS.wave] = -T(FLAME.first);
}

/** The goblins at the well, and in the opening those hauling on the pylon's arms: one a wizard, at least two, either side of it in turn. */
function haulers(w: World): void {
  const o = at(w), [wx, wy] = o.well, all = FLAME.haulers + wizards(w) - 1, ropes = o.grey ? 0 : Math.max(2, wizards(w));
  for (let k = 0; k < ropes; k++) {
    const x = o.pylon + (k & 1 ? 1 : -1) * (6 + (k >> 1) * 1.1), y = 1.9 + (k >> 1) * 1.7;
    body(w, enemyAt(w, ARCH.swarmer, x, y, { face: k & 1 ? 0 : 0.5 }), FTAG.roped, x, y);
  }
  for (let k = 0; k < all - ropes; k++) {
    const x = wx + (k & 1 ? 1 : -1) * (3.2 + (k >> 1) * 0.3), y = wy - 0.8 + (k >> 1) * 1.2;
    body(w, enemyAt(w, ARCH.swarmer, x, y, { face: 0.25 }), FTAG.hauler, x, y);
  }
}

/** Is body i a goblin hauling on a rope tied to the pylon? */
export const hauling = (w: World, i: number): boolean => w.flame!.tag[i] === FTAG.roped && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
/** The arms goblins still haul on: its west one, its east one. */
export function armsRoped(w: World): [boolean, boolean] {
  const out: [boolean, boolean] = [false, false], f = w.flame!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (hauling(w, i)) out[f.spotX[i] < at(w).pylon ? 0 : 1] = true;
  return out;
}
/** A goblin lets go of its rope when it is hit or a wizard comes close. */
function letGo(w: World): void {
  const f = w.flame!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!hauling(w, i)) continue;
    let near = b.lastHit[i] > 0;
    for (let s = 0; s < MAX_SEATS; s++) near ||= b.kind[s] === KIND.wizard && !b.downed[s] && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < FLAME.nerve;
    if (near) f.tag[i] = FTAG.hauler;
  }
}

function guard(w: World, x: number, y: number): void {
  body(w, spawnAlly(w, ARCH.soldier, at(w).x + x, at(w).y + y, { face: 0.5 }), FTAG.guard, x, y);
  w.flame!.state[FS.sat] = w.flame!.state[FS.rising] = 0;
}
export const isLineGuard = (w: World, i: number): boolean => w.flame!.tag[i] === FTAG.guard && w.bodies.kind[i] === KIND.ally;
/** Does the guard, body i, sit hurt or is he getting up? Nothing harms him then, and nobody goes for him. */
export const guardSits = (w: World, i: number): boolean => isLineGuard(w, i) && (w.flame!.state[FS.sat] > 0 || w.flame!.state[FS.rising] > 0);
/** The guard out of health (Mode.spares keeps him at the last of it) sits down where he is; Life, or the wall shut, gets him up. */
function tickGuard(w: World): void {
  const st = w.flame!.state, b = w.bodies, i = w.flame!.tag.findIndex((_, k) => isLineGuard(w, k));
  if (i < 0) return;
  if (st[FS.rising] > 0) { st[FS.rising]--; return; }
  if (!st[FS.sat]) { if (b.hp[i] > 1) return; b.burn[i] = b.burnPool[i] = 0; }
  if (st[FS.phase] === FLAME_PHASE.done) b.hp[i] = Math.max(b.hp[i], b.maxHp[i] * FLAME.closedHp);
  if (b.hp[i] < b.maxHp[i] * FLAME.mended) { st[FS.sat]++; b.down[i] = T(1); return; } // (floored: enemies.ts leaves him be)
  st[FS.sat] = 0;
  st[FS.rising] = b.down[i] = T(FLAME.rises);
}

/** Is the well free to steady: no goblin near it? */
export function wellClear(w: World): boolean {
  const b = w.bodies, [wx, wy] = at(w).well;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && (w.flame!.tag[i] === FTAG.hauler || w.flame!.tag[i] === FTAG.roped) && len(X(w, b.x[i]) - wx, Y(w, b.y[i]) - wy) < FLAME.wellClear) return false;
  return true;
}
/** Is wizard i near enough to the well for X? */
export const atWell = (w: World, i: number): boolean => len(X(w, w.bodies.x[i]) - at(w).well[0], Y(w, w.bodies.y[i]) - at(w).well[1]) <= FLAME.wellReach;

/** The well is steady: Shield, the glass starts west (in the opening, to this pylon and no further yet: runs), and the archers are there. */
function mend(w: World, hands: number): void {
  const st = w.flame!.state;
  st[FS.phase] = FLAME_PHASE.cart;
  st[FS.glass] = 1;
  if (!at(w).grey) tellMended(w, at(w).x + at(w).well[0], at(w).y + at(w).well[1], EL.shield, hands);
  grantRoute(w, EL.shield, ROUTE.shield);
  // (its light rises out of the well and into each wizard, as Life's did)
  if (!at(w).grey) w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: at(w).x + at(w).well[0], y: at(w).y + at(w).well[1], amount: 1, look: EL.shield, ev: EV.infuse, text: 'shield' });
  archers(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.bodies.downed[s]) getUp(w, s, FLAME.closedHp);
  forgetFalls(w);
  note(w, 'The well steadies', at(w).well[0], at(w).well[1]);
}

const myPane = (w: World, k: number): boolean => w.walls.owner[k] >= 0 && isField(w, k);

/** The pane stamper i is up against on its way to its spot, or -1. */
export function paneInWay(w: World, i: number): number {
  const f = w.flame!, b = w.bodies, wl = w.walls, x = b.x[i], y = b.y[i];
  const dx = f.spotX[i] - X(w, x), dy = f.spotY[i] - Y(w, y), d = len(dx, dy);
  if (d < 1e-6) return -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k) || segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) > b.r[i] + STRUCT.wallThickness + 0.15) continue;
    const t = rayHitsSeg(x, y, dx / d, dy / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < d) return k;
  }
  return -1;
}

/** Body i's own spot, in the world. */
const spot = (w: World, i: number): [number, number] => [at(w).x + w.flame!.spotX[i], at(w).y + w.flame!.spotY[i]];

/** Where a stamper is making for this tick: its spot on the cart, or where it stands (to beat on a pane), as one who makes off from the shut wall does. */
export function stamperSpot(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] === FTAG.roped) return spot(w, i);
  if (makesOff(w, i)) return paneInWay(w, i) >= 0 ? [b.x[i], b.y[i]] : undefined;
  if (f.tag[i] !== FTAG.stamper) return undefined;
  return paneInWay(w, i) >= 0 ? [b.x[i], b.y[i]] : spot(w, i);
}

/** Has wizard i crossed to the archers' side (a Blink over the ditch does it)? */
const across = (w: World, i: number): boolean => { const x = X(w, w.bodies.x[i]), y = Y(w, w.bodies.y[i]); return y < FLAME.lineY - FLAME.cartEdge && (at(w).grey || (y > -FLAME.deep && x > CART[0] - 12 && x < at(w).pylon)); };

/** An archer keeps its place on the far bank, where what it looses is the volley's, until a wizard comes across: then it fights. */
export function archerRest(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] === FTAG.pusher || isTorchbearer(w, i)) return spot(w, i);
  if (f.tag[i] !== FTAG.archer) return undefined;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && !b.downed[s] && across(w, s)) return undefined;
  return spot(w, i);
}

/** Which way a stamper faces where it stands: at the pane it is beating, else as it came; one on a rope leans away from the pylon. */
export function stamperFace(w: World, i: number): number {
  if (w.flame!.tag[i] === FTAG.roped) return w.flame!.spotX[i] < at(w).pylon ? 0.5 : 0;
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
    && len(X(w, b.x[i]) - f.spotX[i], Y(w, b.y[i]) - f.spotY[i]) <= FLAME.onHeap && paneInWay(w, i) < 0;
};

/** Where stampers stand along the cart, from its middle, u: the first four's, then between and beyond them when a big party has more coming. */
const STAMP_AT = [-0.9, 1, -2.2, 2.9, 0.05, 1.95, -3.3];

/**
 * Sends a stamper over the causeway: mostly to the part of the cart one pane covers, the fourth to the guard's end. Each
 * gets a spot nobody has, while there is one: two on one spot push each other off it. why: code/2026-12-23-elbow-room
 */
function send(w: World): void {
  const f = w.flame!, had = (at: number): boolean => {
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if ((f.tag[i] === FTAG.stamper || f.tag[i] === FTAG.angry) && w.bodies.kind[i] === KIND.enemy && Math.abs(f.spotX[i] - CART_MID - at) < 0.1) return true;
    return false;
  };
  let sent = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.flame!.tag[i] === FTAG.stamper && w.bodies.kind[i] === KIND.enemy) sent++;
  let end = STAMP_AT[sent & 3];
  if (had(end)) end = STAMP_AT.find((at) => !had(at)) ?? end;
  body(w, enemyAt(w, ARCH.swarmer, CART_MID + end * 1.2, FLAME.lineY - FLAME.from, { face: 0.25 }), FTAG.stamper, CART_MID + end, FLAME.lineY - 0.3);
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
  const o = at(w);
  f.state[FS.phase] = FLAME_PHASE.done;
  f.state[FS.shut] = o.grey ? T(-shutAt(w) / FLAME.shutPace) + T(1) : 1;
  closeGlass(w, 1, glassEnd(w), o.from);
  f.state[FS.volley] = 0;
  if (o.grey) w.enc.state[0] = 0; // nobody stays down
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.downed[s]) getUp(w, s, FLAME.closedHp);
  // the cart is gone, and what was caught inside the line with it; what is outside can't reach anyone
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && f.tag[i] !== FTAG.none && !isTorchbearer(w, i) && (f.tag[i] === FTAG.heap || Y(w, b.y[i]) >= FLAME.lineY)) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  note(w, 'The wall is shut', FLAME.pylons[2], FLAME.lineY);
}

function archers(w: World): void {
  for (const [x, y] of FLAME.archers) body(w, enemyAt(w, ARCH.caster, x, y, { face: 0.25 }), FTAG.archer, x, y);
}

/** Is a wizard near enough that their picture takes in the cart, and not in the middle of a cast (the view holds still for one)? */
const cartInSight = (w: World): boolean => {
  for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s] && nearCart(X(w, w.bodies.x[s])) && w.seats.phase[s] === PHASE.idle) return true;
  return false;
};
/** Is x (counted from the site's origin) near enough to the cart for the view to show it? */
export const nearCart = (x: number): boolean => x - CART_MID < FLAME.sight;
/** Does a goblin stand on the cart, stamping or not? */
export function cartHeld(w: World): boolean {
  const f = w.flame!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && (f.tag[i] === FTAG.stamper || f.tag[i] === FTAG.angry) && X(w, b.x[i]) > CART[0] && X(w, b.x[i]) < CART[1] && Math.abs(Y(w, b.y[i]) - FLAME.lineY) <= FLAME.onHeap) return true;
  return false;
}

/** Does body i stand on the ground the arrows cover? */
function onStretch(w: World, i: number): boolean {
  const x = X(w, w.bodies.x[i]), y = Y(w, w.bodies.y[i]);
  return x > FLAME.stretch[0] && x < FLAME.stretch[1] && y >= FLAME.lineY - FLAME.cartEdge && y < FLAME.deep;
}

/** Is a wizard who is up out on the open stretch? */
export function inTheOpen(w: World, i: number): boolean {
  const b = w.bodies;
  return b.kind[i] === KIND.wizard && !b.downed[i] && onStretch(w, i);
}

/** Is a wizard who is up at the cart: past the open stretch, on this side of the ditch? */
export function atCart(w: World, i: number): boolean {
  const b = w.bodies;
  return b.kind[i] === KIND.wizard && !b.downed[i] && X(w, b.x[i]) <= FLAME.stretch[0] && Y(w, b.y[i]) >= FLAME.lineY - FLAME.cartEdge && (at(w).grey || (X(w, b.x[i]) > CART[0] - 8 && Y(w, b.y[i]) < 14));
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
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.archer && b.kind[i] === KIND.enemy && f.spotX[i] === FLAME.archers[n][0] && len(X(w, b.x[i]) - f.spotX[i], Y(w, b.y[i]) - f.spotY[i]) <= FLAME.atPost) return i;
  return -1;
}
/** Burned from behind the glass, the archers are replaced from the trees; go over there and those you kill stay dead. why: code/2026-12-23-flame-in-the-opening */
function relieve(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && !b.downed[s] && across(w, s)) st[FS.crossed] = 1;
  const gone = FLAME.archers.filter(([x]) => {
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.archer && b.kind[i] === KIND.enemy && f.spotX[i] === x) return false;
    return true;
  });
  if (!gone.length || st[FS.crossed] || st[FS.held]) { st[FS.empty] = 0; return; }
  if (++st[FS.empty] < T(FLAME.relief)) return;
  st[FS.empty] = 0;
  for (const [x, y] of gone) body(w, enemyAt(w, ARCH.caster, x, y - 7, { face: 0.25 }), FTAG.archer, x, y);
}
/** The part of the stretch archer n's arrows land on, x from and to: an even share each, west to east. */
export function archerShare(n: number): [number, number] {
  const [a, b] = FLAME.stretch, each = (b - a) / FLAME.archers.length;
  return [a + each * n, a + each * (n + 1)];
}
/** The pane right in front of archer n, which their arrows burst on, or -1. */
export function muzzled(w: World, n: number): number {
  const wl = w.walls, x = at(w).x + FLAME.archers[n][0], y = at(w).y + FLAME.archers[n][1];
  let best: number = FLAME.muzzle, hit = -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k)) continue;
    const t = rayHitsSeg(x, y, 0, 1, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < best) { best = t; hit = k; }
  }
  return hit;
}
/** The archer whose arrows land at x (counted from the site's origin), or -1. */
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
  const b = w.bodies, wl = w.walls, src = FLAME.archers.map((_, n) => archerBody(w, n)), held = FLAME.archers.map((_, n) => muzzled(w, n));
  const lands = (x: number): number => { const n = archerOver(X(w, x)); return n >= 0 && held[n] < 0 ? src[n] : -1; };
  held.forEach((k, n) => {
    if (src[n] < 0) return;
    const bit = 1 << (r * held.length + n);
    w.flame!.state[FS.flown] |= bit;
    if (k >= 0) w.flame!.state[FS.burst] |= bit;
  });
  setHitKind(HIT_KIND.other);
  for (let s = 0; s < MAX_SEATS; s++) {
    const by = lands(b.x[s]);
    if (by < 0 || !inTheOpen(w, s) || shelter(w, b.x[s], b.y[s]) >= 0) continue;
    const ward = w.seats.ward[s] !== WARD.none;
    if (ward) w.events.push({ tick: w.clock[0], kind: 'fizzle', who: s, x: b.x[s], y: b.y[s], ev: EV.blocked, text: 'Glances off' });
    hitEvent(w, s, applyHit(w, s, ARROW, 0, { scale: ((ward ? FLAME.warded : 1) * FLAME.arrow) / GEAR.arcane, heal: false, scald: false, freeze: false, source: by, dirX: 0, dirY: 1, push: 0, pastWards: true }), EL.arcane);
  }
  // once a pane, however wide it is drawn: its own upkeep already grows with its width. why: design/2026-12-23-shield-walls-anywhere
  const close = (k: number): boolean => held.some((p, n) => p === k && src[n] >= 0);
  const cast = (test: (k: number) => boolean, then: (k: number) => void): void => {
    const hit = Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => myPane(w, k) && test(k));
    for (const k of hit) if (hit.find((j) => wl.owner[j] === wl.owner[k] && wl.born[j] === wl.born[k]) === k) then(k);
  };
  cast((k) => close(k) || lands((wl.x1[k] + wl.x2[k]) / 2) >= 0, (k) => { w.flame!.state[FS.caught] |= 1 << wl.owner[k]; metInFight(w, lands((wl.x1[k] + wl.x2[k]) / 2), wl.owner[k]); drainShield(w, wl.owner[k], FLAME.rankDrain); });
  // the arrows of a pane's nearest archers all strike it at full force
  for (let n = 0; n < held.length; n++) if (held[n] >= 0 && src[n] >= 0) damageWall(w, held[n], 0, 0, at(w).x + FLAME.archers[n][0], at(w).y + FLAME.archers[n][1], 0, 0, src[n]);
  // the volley's last rank breaks it, also a pane that came up halfway through
  cast(close, (k) => crack(w, k, r === FLAME.ranks - 1 ? 1 : 1 / FLAME.ranks));
}

/** Do the archers loose at whoever is in the open? In the opening also before the wall has stopped, or running ahead of it would skip them. */
const shooting = (w: World): boolean => glassStopped(w) || (!at(w).grey && w.flame!.state[FS.phase] === FLAME_PHASE.cart);

/** Is a wizard who is up about to come out from behind the glass's end? In the quiet at the pylon nobody is. */
function nearing(w: World, i: number): boolean {
  const b = w.bodies, x = X(w, b.x[i]), y = Y(w, b.y[i]);
  return b.kind[i] === KIND.wizard && !b.downed[i] && x < FLAME.warnFrom && x >= FLAME.stretch[1] && !resting(w) && y >= FLAME.lineY - FLAME.cartEdge && y < FLAME.deep;
}

/** The archers: a shout, a wait, the ranks, and the next shout, for as long as somebody is out in the open and nobody has been at the cart. */
function volleys(w: World): void {
  const st = w.flame!.state;
  if (st[FS.warning]) st[FS.warning]++;
  else for (let s = 0; s < MAX_SEATS; s++) if (!st[FS.warning] && !st[FS.held] && nearing(w, s)) { st[FS.warning] = 1; note(w, 'Loose!', FLAME.archers[5][0], FLAME.archers[5][1]); }
  if (!shooting(w)) return;
  if (glassStopped(w)) for (let s = 0; s < MAX_SEATS; s++) if (atCart(w, s)) st[FS.held] = 1;
  if (!FLAME.archers.some((_, n) => archerBody(w, n) >= 0)) { st[FS.volley] = 0; return; } // nobody left to loose
  if (!st[FS.volley]) {
    if (st[FS.held]) return;
    if (st[FS.warning] && st[FS.warning] <= T(FLAME.firstWarn)) return;
    let out = false;
    for (let s = 0; s < MAX_SEATS; s++) if (inTheOpen(w, s)) out = true;
    if (!out) return;
    st[FS.warning] ||= T(60); // (whoever is out before any warning gets none)
    st[FS.volleys]++; st[FS.burst] = st[FS.flown] = 0;
    note(w, 'Loose!', FLAME.archers[2][0], FLAME.archers[2][1]);
  }
  const t = ++st[FS.volley], land = t - warnTicks(w);
  for (let r = 0; r < FLAME.ranks; r++) if (land === Math.round((T(FLAME.rankSpan) * r) / (FLAME.ranks - 1))) rank(w, r);
  if (t >= T(st[FS.volleys] <= 1 ? FLAME.firstEvery : FLAME.volleyEvery) && land >= T(FLAME.rankSpan)) st[FS.volley] = 0;
}

/** A goblin's blow lands this tick on the pane in its way, if there is one: it cracks by `share`. */
function beatPane(w: World, i: number, share: number): void {
  const b = w.bodies, k = paneInWay(w, i);
  if (k < 0 || b.ai[i] !== AI.cooldown || b.aiT[i] !== 0) return;
  damageWall(w, k, ARCHETYPES[b.arch[i]].damage, 0, b.x[i], b.y[i], 0, 0, i);
  crack(w, k, share);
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
    beatPane(w, i, FLAME.crack);
  }
  if (coming || st[FS.came]) st[FS.came]++;
  if (!f.wedge[FW.lit]) return;
  const t = ++st[FS.wave], gap = T(FLAME.every / (1 + FLAME.morePer * (n - 1))), cap = FLAME.capBase + FLAME.capPer * n;
  if ((t === 0 || t === T(FLAME.stagger)) && coming < cap) send(w);
  if (t >= Math.max(gap, T(FLAME.stagger) + 1)) st[FS.wave] = -1;
}

/** Where the guard goes: the cart's east end once it burns and after (back to their place in the grey room), else close behind the wizard furthest west. */
export function lineGuardPost(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] !== FTAG.guard) return undefined;
  if (f.state[FS.phase] === FLAME_PHASE.done && at(w).grey) return spot(w, i);
  if (f.state[FS.phase] === FLAME_PHASE.done) return [at(w).x + FLAME.after[0], at(w).y + FLAME.after[1]];
  if (f.wedge[FW.lit]) return [at(w).x + FLAME.guardPost[0], at(w).y + FLAME.guardPost[1]];
  if (!f.state[FS.held] && !f.state[FS.sight] && f.state[FS.stopped] > T(FLAME.goesOn)) return [at(w).x + FLAME.retry[0][0], at(w).y + FLAME.retry[0][1] - 1];
  let by = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && !b.downed[s] && (by < 0 || b.x[s] < b.x[by])) by = s;
  return by < 0 || f.state[FS.phase] === FLAME_PHASE.well ? spot(w, i) : [b.x[by] + 0.6, b.y[by] + FLAME.behind];
}

/** May the guard go for enemy t: not beyond the cart, or the wall shuts with them outside and the ditch between them and their post; and not at the cart while it burns, where the party pours its fire. */
export function lineGuardMinds(w: World, i: number, t: number): boolean {
  const x = X(w, w.bodies.x[t]), y = Y(w, w.bodies.y[t]), by = FLAME.scorch;
  if (w.flame!.tag[i] !== FTAG.guard) return true;
  if (isTorchbearer(w, t)) return false;
  if (w.flame!.wedge[FW.lit] && x > CART[0] - by && x < CART[1] + by && y < FLAME.lineY + by) return false;
  return y > FLAME.lineY - FLAME.guardReach;
}

/**
 * Alone and shot down in the open, you don't get up there by yourself (sink.ts): the crossing starts over. Otherwise
 * running straight across would cost a hurt wizard one fall and be quicker than crossing behind your glass. why: code/2026-12-22-flame-volleys
 */
function noRiseInTheOpen(w: World): void {
  if (!shooting(w) || w.flame!.state[FS.held]) return;
  for (let s = 0; s < MAX_SEATS; s++) if (onStretch(w, s) && risesAlone(w, s)) sinkOf(w)!.falls[s] = 2;
}

/** Everyone down: up again at the last closed glass. What has burned stays burned. */
function restart(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, s = w.seats, wl = w.walls, well = st[FS.phase] === FLAME_PHASE.well, o = at(w);
  /** Is a place the fight's: near its line, or anywhere in its own room? */
  const ours = (x: number, y: number): boolean => o.grey || (Math.abs(Y(w, y)) < FLAME.deep && X(w, x) > FLAME.shut && X(w, x) < o.pylon + 12);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] !== FTAG.heap && (o.grey || f.tag[i] !== FTAG.none) && b.kind[i] !== KIND.none) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] !== TERRAIN && wl.type[k] !== WALL.none) wl.type[k] = WALL.none;
  for (let m = 0; m < w.missiles.alive.length; m++) if (ours(w.missiles.x[m], w.missiles.y[m])) w.missiles.alive[m] = 0;
  // nothing still burning may relight the cart by itself
  for (let z = 0; z < w.zones.type.length; z++) if (ours(w.zones.x[z], w.zones.y[z])) w.zones.type[z] = 0;
  for (let c = 0; c < w.surf.kind.length; c++) if (w.surf.kind[c] === SURF.fire && ours(((c % w.def.w) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / w.def.w) + 0.5) * CELL - w.dims.h / 2)) w.surf.life[c] = 1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.heap) b.burn[i] = b.burnPool[i] = b.lastHit[i] = 0;
  f.wedge[FW.lit] = 0;
  st[FS.wave] = -T(FLAME.first); st[FS.out] = st[FS.volley] = st[FS.volleys] = st[FS.held] = st[FS.empty] = st[FS.crossed] = st[FS.came] = st[FS.hands] = st[FS.drawn] = 0;
  if (!glassStopped(w)) st[FS.pushed] = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i]) continue;
    const [x, y] = well && o.grey ? w.starts[i] : well ? [o.x + o.well[0] + 14 + (i & 1) * 2, o.y + 9 + (i >> 1) * 2] : [o.x + FLAME.retry[i][0], o.y + FLAME.retry[i][1]];
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    getUp(w, i, 1);
    for (let e = 1; e <= N_EL; e++) s.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    s.conc[i] = concMax(w, i);
  }
  forgetFalls(w);
  if (well) { haulers(w); guard(w, o.well[0] + 4, FLAME.guard[1]); } else { archers(w); guard(w, FLAME.retry[0][0] + 1, FLAME.retry[0][1] + 1); }
  note(w, 'Again', X(w, b.x[0]), Y(w, b.y[0]));
}

const canSteady = (w: World, i: number): boolean => atWell(w, i) && wellClear(w);
/** Wizard i's work at the well (mending.ts). */
export function flameWork(w: World, i: number): Work | null {
  const st = w.flame?.state;
  if (!st || !st[FS.on] || st[FS.phase] !== FLAME_PHASE.well || at(w).grey || !canWork(w, i) || !canSteady(w, i)) return null;
  const o = at(w);
  return { x: o.x + o.well[0], y: o.y + o.well[1], el: EL.shield, k: Math.min(1, st[FS.hands] / T(FLAME.hands)) };
}
/** X, held in the opening: steadies the well once it is clear, and starts the room over once it is done. */
export function flamePress(w: World, inputs: readonly PlayerInput[]): void {
  const f = w.flame!, s = w.seats, phase = f.state[FS.phase];
  if (!f.state[FS.on] || phase === FLAME_PHASE.cart || (phase === FLAME_PHASE.done && !at(w).grey)) return;
  if (phase === FLAME_PHASE.well) {
    const hands = handsAt(w, inputs, canSteady);
    f.state[FS.hands] = handsOn(w, f.state[FS.hands], hands);
    if (at(w).grey ? hands : f.state[FS.hands] >= T(FLAME.hands)) mend(w, hands);
    return;
  }
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !s.active[i] || !(inp.buttons & BTN.use)) continue;
    if (s.prevButtons[i] & BTN.use) continue;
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

/** Ticks from now to the shout of the next volley (Infinity while none is under way). */
export const clearLeft = (w: World): number => {
  const st = w.flame!.state;
  return st[FS.volley] ? T(st[FS.volleys] <= 1 ? FLAME.firstEvery : FLAME.volleyEvery) - st[FS.volley] : Infinity;
};

/** Where nobody walks: through the cart, which fills the causeway, and out ahead of the glass before it has stopped (else a friend at the cart lights it before a volley is called). */
function keepIn(w: World): void {
  const b = w.bodies, o = at(w);
  if (o.grey && !glassStopped(w)) for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.x[s] < FLAME.pylons[1]) b.x[s] = FLAME.pylons[1];
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && X(w, b.x[s]) > CART[0] - 3 && X(w, b.x[s]) < CART[1] + 3 && Math.abs(Y(w, b.y[s]) - FLAME.lineY) < FLAME.cartEdge && cartComing(w) === 0) b.y[s] = o.y + FLAME.lineY + (Y(w, b.y[s]) < FLAME.lineY ? -1 : 1) * FLAME.cartEdge;
}

/** Nobody walks through the well. A goblin or a guard who walks into it is carried on round it, or they would stand pushing at it with their goal behind it. */
function keepOffWell(w: World): void {
  const b = w.bodies, o = at(w), x = o.x + o.well[0], y = o.y + o.well[1];
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.wizard && b.kind[i] !== KIND.ally && b.kind[i] !== KIND.enemy) continue;
    const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy), r = FLAME.wellBody[w.flame!.state[FS.phase] === FLAME_PHASE.well ? 0 : 1] + b.r[i];
    if (d >= r) continue;
    let nx = d < 1e-6 ? 0 : dx / d, ny = d < 1e-6 ? 1 : dy / d;
    const into = -(b.vx[i] * nx + b.vy[i] * ny);
    if (b.kind[i] !== KIND.wizard && into > 0) {
      const k = (b.vy[i] * nx - b.vx[i] * ny < 0 ? -into : into) / (T(1) * r), tx = nx - ny * k, ty = ny + nx * k, l = len(tx, ty);
      nx = tx / l; ny = ty / l;
    }
    b.x[i] = x + nx * r; b.y[i] = y + ny * r;
  }
}

/** The opening's quiet moment: the glass has closed as far as this pylon, and waits there for somebody to try their Shield. */
export function resting(w: World): boolean {
  const o = at(w), st = w.flame!.state, end = glassEnd(w);
  if (o.grey || st[FS.phase] !== FLAME_PHASE.cart || end > o.pylon || end <= o.pylon - FLAME.glassPace / 60 || st[FS.calm] >= T(FLAME.calm)) return false;
  if (st[FS.calm] < T(FLAME.landed)) return true;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.ward[s] !== WARD.none) return false;
  for (let k = 0; k < MAX_WALLS; k++) if (myPane(w, k)) return false;
  return true;
}

/** The opening: is it time to lay the fight? The battery's glass has run to its end, and a wizard comes up to the dark pylon. */
function wakes(w: World): boolean {
  const o = at(w), b = w.bodies;
  if (!glassBack(w) || glassRunning(w)) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && len(X(w, b.x[s]) - o.pylon, Y(w, b.y[s])) < FLAME.wake) return true;
  return false;
}

/** The wall is shut in the opening: whoever is left outside runs off into the trees. */
function scatter(w: World): void {
  const f = w.flame!, b = w.bodies;
  const running = glassEnd(w) > shutAt(w);
  f.state[FS.shut]++; // (it counts on: wallShut)
  if (running) closeGlass(w, 1, glassEnd(w), at(w).from);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || f.tag[i] === FTAG.none || isTorchbearer(w, i)) continue;
    // caught on the party's side of the glass there is no way back: it fights like any other
    if (Y(w, b.y[i]) > FLAME.lineY && X(w, b.x[i]) > glassEnd(w)) { f.tag[i] = FTAG.none; continue; }
    flee(w, i);
    beatPane(w, i, FLAME.breakOut);
    // one that found no way out is gone once nobody can see it
    if (!running && !onScreen(w, b.x[i], b.y[i])) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  }
}
/** Is body i making off from the shut wall? */
export const makesOff = (w: World, i: number): boolean => !!w.flame && w.flame.tag[i] === FTAG.pusher && w.flame.state[FS.phase] === FLAME_PHASE.done;
/** Body i makes off north, by the log road it came down, and is gone among the trees. */
function flee(w: World, i: number): void {
  const f = w.flame!, b = w.bodies, x = X(w, b.x[i]), y = Y(w, b.y[i]), side = Math.max(-FLAME.road, Math.min(FLAME.road, x - CART_MID));
  f.tag[i] = FTAG.pusher;
  // against the rock beside it: slantwise back onto it first
  if (y > FLAME.roadTop && Math.abs(x - CART_MID) < FLAME.road * 2 && Math.abs(x - CART_MID - side) > 0.2) { f.spotX[i] = CART_MID + side; f.spotY[i] = y - 1; }
  else { f.spotX[i] = CART_MID + side; f.spotY[i] = -FLAME.cartFrom - 4; }
  if (Y(w, b.y[i]) < -FLAME.cartFrom) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
}
/** The cart's run onto the road: two goblins push it from behind, then make off. */
function pushCart(w: World): void {
  const f = w.flame!, b = w.bodies, far = cartComing(w);
  if (far === undefined) return;
  if (far > 0 && !f.state[FS.pushed]) {
    f.state[FS.pushed] = 1;
    for (const x of [-1.6, 1.6]) { const i = enemyAt(w, ARCH.swarmer, CART_MID + x, FLAME.lineY - far - 1.7, { face: 0.25 }); body(w, i, FTAG.pusher, CART_MID + x, -far - 1.7); if (i >= 0) b.speedMult[i] = FLAME.push; }
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.pusher && b.kind[i] === KIND.enemy) { if (far > 0) f.spotY[i] = FLAME.lineY - far - 1.7; else flee(w, i); }
}

/** The room each tick, after the seats and before the enemies. */
export function tickFlame(w: World): void {
  const st = w.flame!.state, o = at(w);
  if (!st[FS.on]) { if (wakes(w)) layFlame(w); return; }
  if (o.grey) placeJoiners(w);
  keepOffWell(w);
  tickGuard(w);
  if (st[FS.phase] === FLAME_PHASE.done) { if (o.grey) st[FS.shut]++; else { scatter(w); tickSlipped(w); } return; }
  keepIn(w);
  tickSink(w);
  noRiseInTheOpen(w);
  if (flameFought(w) && allDown(w)) { if (++st[FS.out] >= T(FLAME.again)) restart(w); return; }
  st[FS.out] = 0;
  if (st[FS.phase] === FLAME_PHASE.well) { letGo(w); return; }
  st[FS.calm]++;
  if (!glassStopped(w)) {
    if (!resting(w)) st[FS.glass]++;
    closeGlass(w, 1, glassEnd(w), o.from);
    if (glassStopped(w) && !o.grey) layCart(w);
    if (glassStopped(w)) note(w, 'The wall stops: a cart is in its way', FLAME.pylons[1], FLAME.lineY);
  }
  if (glassStopped(w)) { st[FS.stopped]++; if (cartInSight(w)) st[FS.sight]++; }
  if (!o.grey) pushCart(w);
  burnCart(w);
  if (!o.grey) tickSlipped(w);
  if ((st[FS.phase] as number) === FLAME_PHASE.done) return;
  stampers(w);
  relieve(w);
  volleys(w);
}

/** The fight won and its wall shut from end to end, for a start past it. */
export function flameWon(w: World): void {
  const st = w.flame?.state;
  if (!st) return;
  st[FS.on] = 1;
  grantRoute(w, EL.shield, ROUTE.shield);
  burned(w);
  st[FS.shut] = T((FLAME.pylons[1] - shutAt(w)) / FLAME.shutPace) + 1;
  st[FS.news] = 1; st[FS.passed] = -1; // (the news told, and its trail followed: slipped.ts)
  closeGlass(w, 1, glassEnd(w), at(w).from);
  w.events.length = 0;
}

/** The route's checkpoints with one more: free play stays the last. */
export const beforeFreePlay = (all: readonly Checkpoint[], one: Checkpoint): Checkpoint[] => [...all.filter((c) => c.id !== 'freeplay'), one, ...all.filter((c) => c.id === 'freeplay')];

/** The fight at the opening's dark pylon, over that world's own rules. why: code/2026-12-23-flame-in-the-opening */
export function withFlame(m: Mode): Mode {
  const mine = (w: World): boolean => flameOn(w);
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (flameSite(w.def) && w.battery) w.flame = newFlame(); },
    press: (w, inputs) => { m.press?.(w, inputs); if (mine(w)) flamePress(w, inputs); },
    director: (w) => { m.director(w); if (w.flame) tickFlame(w); },
    spares: (w, i) => (mine(w) && (isLineGuard(w, i) || i === newsBody(w) || waitsForFire(w, i))) || (m.spares?.(w, i) ?? false),
    unhurt: (w, i) => (mine(w) && (guardSits(w, i) || i === newsBody(w))) || (m.unhurt?.(w, i) ?? false),
    struck: (w, src, t, o) => (mine(w) && w.bodies.kind[t] === KIND.enemy && w.bodies.arch[t] === ARCH.heap ? 'skip' : m.struck?.(w, src, t, o)),
    enemies: {
      ...m.enemies,
      holdAt: (w, i) => (mine(w) ? stamperSpot(w, i) : undefined) ?? m.enemies?.holdAt?.(w, i),
      holdFace: (w, i) => (mine(w) && (w.flame!.tag[i] === FTAG.stamper || w.flame!.tag[i] === FTAG.roped || w.flame!.tag[i] === FTAG.pusher) ? stamperFace(w, i) : m.enemies?.holdFace?.(w, i)),
      restAt: (w, i) => (mine(w) ? archerRest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i),
      allyPost: (w, i) => (mine(w) ? lineGuardPost(w, i) ?? newsPost(w, i) : undefined) ?? m.enemies?.allyPost?.(w, i),
      allyMinds: (w, i, t) => (mine(w) && w.flame!.tag[i] === FTAG.guard ? lineGuardMinds(w, i, t) : m.enemies?.allyMinds?.(w, i, t) ?? true),
    },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.flame ? [w.flame] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.flame) w.flame.tag[i] = 0; },
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'shield', name: 'The shield fight: the dark pylon past the bridge', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'battery-repair')?.apply(w);
      glassAtEnd(w);
      const o = at(w), b = w.bodies;
      for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { b.x[i] = o.x + o.pylon + 16 + (i & 1) * 2; b.y[i] = o.y + 5 + (i >> 1) * 2; }
    } }),
  };
}

/** The opening's dark pylons past the battery's glass, world x, west to east, and how far west their channel runs: from the far end of the line up to the dark pylon, none where the cart stands. */
export function flamePylons(def: RoomDef): { at: number[]; from: number } | undefined {
  const o = flameSite(def);
  if (!o || o.grey) return undefined;
  const evenly = (a: number, b: number): number[] => { const n = Math.round((b - a) / 9.5); return Array.from({ length: n + 1 }, (_, i) => o.x + a + ((b - a) * i) / n); };
  return { at: [...evenly(FLAME.shut + 1, CART[0] - 2), ...evenly(CART[1] + 2, FLAME.pylons[1]).slice(0, -1), ...evenly(FLAME.pylons[1], o.pylon)], from: o.x + FLAME.shut };
}
