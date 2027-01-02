/**
 * The opening's harbor: the stop where Cold is learned (docs/campaign/canon.md). The bay is the academy's wall on that side.
 * Its cold store has run wild and frozen it, so goblins walk in over the ice.
 *
 *   STILL  the store is well and the bay is open water, until the guards' yard has been put out (yard-fire.ts).
 *   QUAY   the bay is frozen. Goblins stand along the way up the quay and more keep walking in over the ice, a few out at
 *          once, for as long as the store is wild: this fight isn't won by killing. The store breathes out every few seconds
 *          (ice.ts tickGust), so Water freezes them, and the wind holds a wizard to half their pace. Fire calms the crystal,
 *          or hauling its doors to by hand.
 *   STORE  calm: no more gusts, no more goblins, and Cold comes to everybody. A crowd is on its way over the ice, too far out to fight.
 *   CRACK  somebody has cast Cold, or a while went by: the ice cracks, and goes with the crowd on it.
 *   SWIM   they swim for the quay and climb out at the three places there are, soaked: Cold stops them.
 *   OVER   nobody is left. The bay is open water, and with Cold a wizard lays their own way over it to the lighthouse's rock,
 *          past the 20 u the storm has taken out of the causeway. Once that is mended, goblins come back to the quay on
 *          floes (floes.ts), and the rocks on the haul road go with the last of them.
 *
 * The lighthouse is the harbor's other well gone wild: as the first wizard comes down the stair the view looks round once at
 * both (IS.look; client view3d/harbor-look.ts), and nothing wakes meanwhile; if a fight holds it up (gap.ts) and they wake first, it is let be. The haul road to the quarry (quarry.ts) starts beside the store, its foot under ice until freeRoad.
 *
 * The bay itself, who falls in and the gusts are ice.ts, shared with the grey room this was tried in (`#ice`). Every place
 * here is counted from the store's crystal (the marker cold-well). why: code/2026-12-23-the-bay-on-the-map
 */
import { cosTurns, sinTurns } from './trig';
import { canWork, handsAt, handsOn, tellMended, type Work } from './mending';
import { ARCH } from './archetypes';
import { BODY, CELL, T } from './config';
import { EL } from './elements';
import { beforeFreePlay } from './flame';
import { FLOES, floesComing, floesGone, leapTo, lateFloes, newFloes, rides, tickFloes } from './floes';
import { LOOKS, hitSoon } from './gap';
import { len } from './geom';
import { drench } from './hit';
import { ICE, ICE_PHASE, IS, afloat, breakUp, calmDown, iceSpawn, inBox, justThawed, openWater, keepStatues, lateIce, newIce, tickGust, thawing, iceSite, type Box, type IceSite } from './ice';
import type { PlayerInput } from './input';
import { harborFolkGone } from './harbor-folk';
import { gateWide } from './main-gate';
import type { Mode } from './mode';
import { getUp } from './rally';
import { markerOf, type RoomDef } from './room';
import { ROUTE, grantRoute } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { LAMP, LAMP_PHASE, LS, lampAt, lateLamp, newLamp, pressLamp, tickLamp, douses, touchLamp } from './lighthouse';
import { atan2Turns } from './trig';
import { turnToward } from './enemies';
import { DT, EV, KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';
import { YF_PHASE, yardFirePhase } from './yard-fire';

type At = readonly [number, number];

export const BAY = {
  /** The quay, and the causeway up to its gap: the land the water puts a wizard out on who has nothing to go back to. */
  land: [[-9, 8, 18, 59], [-15, 52, -8, 58]] as readonly Box[],
  /** The lighthouse's rock, all of it, and its dry top. Before Cold nobody can walk off it: the water puts whoever got there out at the quay. */
  rock: [-88, 38, -36, 70] as Box, top: [-88, 38, -66, 64] as Box,
  /** The part of it that the water puts a wizard out on, once they may be there: the old road over its low end. */
  ashore: [-62, 52, -42, 58] as Box,
  /** s your own ice lasts with nobody by it: long enough for a friend 12 u behind. */
  lasts: 10,
  /** The rocks that came down on the haul road's foot, frozen fast under their snow: what they fill; and once they are to go, s until they stir, s they take to go, and s the clock of it runs on after, for the thaw it begins (client view3d/snow.ts). */
  road: [-27.5, -9, -17, 0] as Box, holds: 1, melts: 3, after: 22,
  /** How far down the stair the first wizard is for the look round, so that it is over as they reach the foot; s it takes there and back; and u from the stair's foot within which a wizard's view goes. */
  looks: 27, look: 4.2, sees: 45,
  /** What all of this reaches; how far a gust runs; and the stair with the ground beside its top, out of the wind. */
  near: [-150, -4, 24, 112] as Box, runs: 75, lee: [9.6, -4, 24, 45] as Box,
  /** The store's door, and the stair's foot. */
  door: [0, 10] as At, foot: [14, 48] as At,
  /** Where the ice ends in the south, from west to east (thinFrom): it covers the bay in front of the store, and leaves 25 u of open water round the lighthouse's rock. */
  thin: [[-144, 11], [-118, 11], [-100, 8], [-82, 12], [-64, 13], [-50, 20], [-37, 22], [-26, 26], [-18, 29], [-9, 35], [30, 36]] as readonly At[],
  /** The crystal as it stands in its arch, u from its place: its middle, and u round that which Fire has to touch. u from its place that X reaches to haul its doors to, and that a wizard whose Fire counts may stand. */
  gem: [0, -1.2, 2.2], haul: 5.4, by: 10.5,
  /**
   * Once it is calm its doors swing to by themselves from wherever they have been hauled: s until they start, and s they take. Whoever stands
   * in their way, a box, is put out of it: s until that starts (the wind's last breath), and how fast, u/s.
   */
  doors: { /** Of the east leaf (the west one is its mirror): where its hinge stands, u across it, and how far it stands open, turns: past square, clear of the buttresses. */ hinge: [2.95, 1] as At, wide: 2.95, ajar: 0.31, waits: 0.35, swings: 0.95, way: [-3.3, -2, 3.3, 4.5] as Box, clears: 0.1, out: 9 },
  /** One-rune Cold hits a gust is worth to a goblin. */
  chill: 0.8,
  /** Where the first goblins stand, in the order they are laid: ICE.walkers says how many. The first `slushed` waded in and are still soaked, for the first gust to freeze. */
  spots: [[6, 36], [0, 34], [7.1, 30.3], [-2, 26], [4, 22], [-4, 18], [3, 16], [0, 13], [-7, 21], [7, 18], [0, 20], [-2, 15], [6, 13], [-7, 15], [8, 22], [-4, 23], [2, 25]] as readonly At[],
  slushed: 2,
  /** Which of those (counted from 0) pries at the fishers' crates, and the way it faces for it (turns). */
  pries: 2, crate: 0,
  /** The others walk up and down from their places: u each way (one after another), what they keep to, the share of their pace, s for one round of it, and the shares of it spent on the way out and at each end. */
  strolls: [[-3, 0.5], [0, 3], [3, -0.5], [0, -3]] as readonly At[], keeps: [-7, 13, 6.5, 38] as Box, strolling: 0.4, cycle: 8, way: 0.34, stays: 0.16,
  /** u at which one that has stopped turns to a wizard and jeers. */
  jeers: 20,
  /** u from a wizard to the crystal within which they are laid, and from one on the quay to a goblin at which the store begins to blow; and how near one comes to a goblin before it leaves its place. */
  lays: 60, wakes: 13, rouses: 9,
  /** s from their waking to the first gust. */
  firstGust: 2.5,
  /** The next ones: u west of whoever is furthest up the quay, at least so far from the crystal, and between which y (the ice ends south of there). */
  comes: 28, out: -30, comesY: [9, 22],
  /** s of quiet after the store is calm before Cold comes, and before the crowd sets out. */
  cold: 1.5, crowd: 2,
  /** The crowd's rows: the first one's x as the ice goes, where they set out from, and their middle's y. How near a wizard may come before they go for them. */
  rowX: -18, rowFrom: 16, rowY: 13, nerve: 6,
  /** u from a wizard who has left the harbor within which goblins still go for them. */
  chases: 25,
  /** The quay with its landings and the causeway's near end, and the road's foot beside it. */
  quay: [-19.5, -10, 24, 64] as Box,
  /** u from a wizard within which a goblin off a floe goes for them wherever it is. */
  nears: 14,
  /** s a goblin off a floe goes on for a wizard after a hit; and the sea close round the rock and the broken causeway's far end, which it has to get clear of. */
  angry: 6, round: [-92, 34, -24, 76] as Box,
  /** s the ice cracks at most, waiting for the crowd to be out on it and for somebody to have come out of the store. */
  cracks: 9,
  /** s with everyone down before they are up again. */
  retry: 2.5,
} as const;

/** The ice's south edge at x, both from the crystal: BAY.thin, with teeth in it. */
export function thinFrom(x: number): number {
  const at = BAY.thin, tooth = (n: number): number => Math.abs(x / n - Math.floor(x / n) - 0.5) * 2;
  let k = 1;
  while (k < at.length - 1 && at[k][0] < x) k++;
  const [ax, ay] = at[k - 1], [bx, by] = at[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax) - 2.2 * tooth(7) - 1.1 * tooth(2.6);
}

/** Has this room the harbor: its crystal, and its bay on the lowest ground there is? */
export const hasHarbor = (def: RoomDef): boolean => !!(markerOf(def, 'cold-well') && def.height && def.regions.some((r) => r.id === 'bay'));

function siteOf(def: RoomDef): IceSite {
  const { x, y } = markerOf(def, 'cold-well')!, well = markerOf(def, 'lightning-well')!, g = def.regions.find((r) => r.id === 'bay')!, { rows, metres } = def.height!;
  const gw = Math.round(def.w / CELL), bay = new Uint8Array(gw * Math.round(def.h / CELL)), low = String(metres.indexOf(Math.min(...metres)));
  const box = ([x0, y0, x1, y1]: Box): Box => [x + x0, y + y0, x + x1, y + y1], cell = (v: number, size: number): number => Math.round((v + size / 2) / CELL);
  for (let cy = cell(g.y, def.h); cy < cell(g.y + g.h, def.h); cy++) for (let cx = cell(g.x, def.w); cx < cell(g.x + g.w, def.w); cx++) {
    if (def.terrain[cy]?.[cx] !== '.' || rows[cy][cx] !== low) continue;
    const px = (cx + 0.5) * CELL - def.w / 2 - x, py = (cy + 0.5) * CELL - def.h / 2 - y;
    bay[cy * gw + cx] = py > thinFrom(px) ? 2 : 1;
  }
  return { land: BAY.land.map(box), near: box(BAY.near), lee: box(BAY.lee), breath: [x, y + 2], runs: BAY.runs, chill: BAY.chill, crystal: [x, y], gem: [x + BAY.gem[0], y + BAY.gem[1], BAY.gem[2]], by: BAY.by, lasts: BAY.lasts, bay,
    core: { x: well.x, y: well.y, r: LAMP.gem, touch: touchLamp, wakes: douses },
    beyond: (w) => (harborPhase(w) <= ICE_PHASE.quay ? undefined : box(BAY.ashore)),
    cutOff: (w, px, py) => harborPhase(w) <= ICE_PHASE.quay && inBox(BAY.rock, px - x, py - y) };
}

/** Is this world's ice the harbor's, not the grey room's? */
export const isHarbor = (w: World): boolean => !!w.ice && !!w.yardFire;

/** A place counted from the crystal, in the world. */
export function byStore(w: World, [x, y]: At): [number, number] { const o = iceSite(w).crystal; return [o[0] + x, o[1] + y]; }
export const harborPhase = (w: World): number => (isHarbor(w) ? w.ice!.state[IS.phase] : ICE_PHASE.still);

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
/** Is a wizard anywhere at the harbor? */
export function atHarbor(w: World): boolean {
  const [ox, oy] = byStore(w, [0, 0]);
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && inBox(BAY.near, w.bodies.x[s] - ox, w.bodies.y[s] - oy)) return true;
  return false;
}
/** Is it being fought: the downed and starting over are its business then, not the battery's? */
export const harborFought = (w: World): boolean => isHarbor(w) && ((w.ice!.state[IS.woke] > 0 && harborPhase(w) < ICE_PHASE.over) || floesComing(w)) && atHarbor(w);

const ours = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.ice!.ours[i] > 0 && w.bodies.hp[i] > 0;
const left = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) n++; return n; };
/** u from (x, y) to the nearest wizard, the downed ones too unless `up`. */
function nearest(w: World, x: number, y: number, up = false): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && !(up && w.bodies.downed[s])) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}
function goblin(w: World, at: At, tag: number): number {
  const i = spawnEnemy(w, ARCH.swarmer, ...byStore(w, at));
  if (i >= 0) w.ice!.ours[i] = tag;
  return i;
}
const most = (w: World): number => ICE.walkers[0] + ICE.walkers[1] * (party(w) - 1);

/** The first goblins at their places, fewer by whoever is still there. */
function lay(w: World): void {
  const st = w.ice!.state;
  st[IS.laid] = 1; st[IS.woke] = 0; st[IS.came] = 0; st[IS.since] = 0; st[IS.front] = 0;
  for (let n = left(w), k = 0; n < most(w); n++, k++) { const i = goblin(w, BAY.spots[k], 1); if (i >= 0) { st[IS.came]++; w.ice!.spot[i] = k + 1; } }
}

/** Do the rocks shut the haul road's foot? */
export const roadShut = (w: World): boolean => isHarbor(w) && w.ice!.state[IS.road] < T(BAY.holds + BAY.melts);
/** s since those rocks began to go, at `alpha` of a tick on; under 0: not yet. */
export const roadBreaks = (w: World, alpha = 0): number => (isHarbor(w) && w.ice!.state[IS.road] ? (w.ice!.state[IS.road] - 1 + alpha) / T(1) - BAY.holds : -BAY.holds);
/** The rocks on the road go: for whatever is won last at the harbor to call. */
export function freeRoad(w: World): void { if (isHarbor(w) && !w.ice!.state[IS.road]) w.ice!.state[IS.road] = 1; }
/** The road as it is once its rocks have gone, for starting past it. */
export function roadGone(w: World): void { w.ice!.state[IS.road] = T(BAY.holds + BAY.melts + BAY.after); floesGone(w); }
/** The line across the road that they shut, or undefined. */
export function roadLine(w: World): [number, number, number, number] | undefined {
  if (!roadShut(w)) return undefined;
  const [ox, oy] = byStore(w, [0, 0]), [x0, y0, x1, y1] = BAY.road, y = oy + (y0 + y1) / 2;
  return [ox + x0, y, ox + x1, y];
}
/** Nobody walks through them: whoever is in there is put out on the nearer side of it, the quay's or the road's. */
function holdRoad(w: World): void {
  if (!roadShut(w)) return;
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]), [x0, y0, x1, y1] = BAY.road;
  for (let i = 0; i < b.kind.length; i++) {
    const x = b.x[i] - ox, y = b.y[i] - oy, r = b.r[i];
    if (b.kind[i] === KIND.none || x < x0 || x > x1 || y < y0 - r || y > y1 + r) continue;
    b.y[i] = oy + (y > (y0 + y1) / 2 ? y1 + r : y0 - r);
  }
}
function tickRoad(w: World): void {
  const st = w.ice!.state;
  if (st[IS.road] && st[IS.road] < T(BAY.holds + BAY.melts + BAY.after)) st[IS.road]++;
}

/** The look round, once: how far along it is, 0..1, or undefined while there is none. */
export function lookRound(w: World): number | undefined {
  const t = isHarbor(w) ? w.ice!.state[IS.look] : 0;
  return t && t < T(BAY.look) ? t / T(BAY.look) : undefined;
}
/** Is it under way? It starts as the first wizard is most of the way down the stair, in a gap (gap.ts). */
function looking(w: World): boolean {
  const st = w.ice!.state, [ox, oy] = byStore(w, [0, 0]), [x0, , x1] = BAY.land[0];
  let down = st[IS.look] > 0;
  for (let s = 0; s < MAX_SEATS && !down; s++) { const x = w.bodies.x[s] - ox; down = isWizard(w, s) && x > x0 && x < x1 && w.bodies.y[s] - oy > BAY.looks; }
  if (!down) return false;
  if (!st[IS.look] && hitSoon(w, ox + BAY.foot[0], oy + BAY.foot[1], BAY.sees)) { if (++st[IS.waits] >= T(LOOKS.waits)) st[IS.look] = T(BAY.look); return false; }
  if (st[IS.look] < T(BAY.look)) st[IS.look]++;
  return st[IS.look] < T(BAY.look);
}

/** They stand till somebody has come down to them, or touched one. */
function wake(w: World): void {
  const st = w.ice!.state, b = w.bodies, [, y0] = byStore(w, [0, BAY.land[0][1]]), [x1] = byStore(w, [BAY.lee[0], 0]);
  let first = 0, seen = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!ours(w, i) || b.frozen[i]) continue;
    if (first++ < BAY.slushed) drench(w, i);
    if (b.lastHit[i] > 0) seen = true;
    for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && (b.x[s] < x1 || b.y[s] > byStore(w, [0, BAY.lee[3]])[1]) && b.y[s] > y0 && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < BAY.wakes) seen = true;
  }
  if (!seen && !st[IS.heat] && !st[IS.haul]) return;
  st[IS.woke] = 1; st[IS.since] = 0; st[IS.gust] = T(BAY.firstGust);
}

/** One leaves its place for a wizard who comes near it, or who hurt it. */
function rouse(w: World): void {
  const b = w.bodies, ice = w.ice!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ice.ours[i] === 1 && ours(w, i) && (b.lastHit[i] > 0 || nearest(w, b.x[i], b.y[i], true) < BAY.rouses)) ice.ours[i] = 3;
}

/** More walk in over the ice, from out of sight and a little ahead of whoever is furthest up the quay. */
function walkIn(w: World): void {
  const st = w.ice!.state, b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
  if (++st[IS.since] < T(ICE.every) || left(w) >= most(w)) return;
  let lead = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && (lead < 0 || b.y[s] < b.y[lead])) lead = s;
  st[IS.since] = 0;
  if (lead < 0) return;
  const x = Math.min(BAY.out, b.x[lead] - ox - BAY.comes), y = Math.max(BAY.comesY[0], Math.min(BAY.comesY[1], b.y[lead] - oy - 3)) + (st[IS.came] % 4) * 2;
  if (goblin(w, [x, Math.min(y, thinFrom(x) - 1.5)], 3) >= 0) st[IS.came]++;
}

/** What a goblin that keeps to its place on the quay is at. */
export const QUAY_DOES = { strolls: 0, waits: 1, pries: 2, jeers: 3 } as const;
/** The same for body i, or undefined: it is none of those, or frozen. */
export function quayDoes(w: World, i: number): number | undefined {
  if (!isHarbor(w) || !ours(w, i) || w.ice!.ours[i] !== 1 || w.bodies.frozen[i]) return undefined;
  if (strolls(w, i)) return QUAY_DOES.strolls;
  if (nearest(w, w.bodies.x[i], w.bodies.y[i], true) < BAY.jeers) return QUAY_DOES.jeers;
  return w.ice!.spot[i] === BAY.pries + 1 ? QUAY_DOES.pries : QUAY_DOES.waits;
}
/** Where body i's walk takes it at this moment, or undefined while it stops at one end of it. */
function strolls(w: World, i: number): At | undefined {
  const k = w.ice!.spot[i] - 1;
  if (k < 0 || k === BAY.pries) return undefined;
  const u = ((w.clock[0] + k * T(2.3)) % T(BAY.cycle)) / T(BAY.cycle), out = u < BAY.way, back = u >= BAY.way + BAY.stays && u < 2 * BAY.way + BAY.stays;
  if (!out && !back) return undefined;
  const [x, y] = BAY.spots[k], [dx, dy] = BAY.strolls[k % BAY.strolls.length], [x0, y0, x1, y1] = BAY.keeps;
  // (past the edge of what they keep to it goes the other way)
  return out ? [x + dx < x0 || x + dx > x1 ? x - dx : x + dx, y + dy < y0 || y + dy > y1 ? y - dy : y + dy] : [x, y];
}
/** Those at their places: up and down the quay, or stopped and turned to whoever they see. */
function atPlace(w: World, i: number): [number, number, number?] {
  const b = w.bodies, to = strolls(w, i);
  if (to) return [...byStore(w, to), BAY.strolling];
  const does = quayDoes(w, i);
  if (does === QUAY_DOES.pries) turnToward(w, i, BAY.crate, 1);
  else if (does === QUAY_DOES.jeers) {
    let s = -1, d = Infinity;
    for (let j = 0; j < MAX_SEATS; j++) if (isWizard(w, j) && !b.downed[j] && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < d) { s = j; d = len(b.x[j] - b.x[i], b.y[j] - b.y[i]); }
    if (s >= 0) turnToward(w, i, atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]), 1);
  }
  return [b.x[i], b.y[i]];
}

const abreast = (w: World): number => ICE.row[0] + ICE.row[1] * (party(w) - 1);
/** Where the crowd's nth goblin stands as the ice goes. */
const rowSpot = (w: World, n: number): At => { const a = abreast(w), r = Math.floor(n / a); return [BAY.rowX - r * ICE.rowGap, BAY.rowY + ((n % a) - (a - 1) / 2) * ICE.abreast]; };
/** The crowd sets out: three rows, fewer by whoever is left of those before, but always one. */
function setOut(w: World): void {
  const a = abreast(w), count = Math.max(a, a * ICE.rows - left(w));
  for (let n = 0; n < count; n++) { const [x, y] = rowSpot(w, n); goblin(w, [x - BAY.rowFrom, y], 2); }
}
/** Which of the crowd body i is, counted among those still there. */
function nth(w: World, i: number): number { let n = 0; for (let j = MAX_SEATS; j < i; j++) if (ours(w, j) && w.ice!.ours[j] === 2) n++; return n; }
/** Is the crowd where the ice will go under them, and somebody out of the store to see it? */
function set(w: World): boolean {
  const b = w.bodies, [, y] = byStore(w, [0, BAY.door[1] + 2]);
  let out = false;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && b.y[s] > y) out = true;
  if (!out) return false;
  for (let i = MAX_SEATS, n = 0; i < MAX_BODIES; i++) {
    if (!ours(w, i) || w.ice!.ours[i] !== 2) continue;
    const [x, sy] = byStore(w, rowSpot(w, n++));
    if (!b.frozen[i] && waits(w, i) && len(b.x[i] - x, b.y[i] - sy) > 1.5) return false;
  }
  return true;
}

/** Everybody back on their feet at `at`, two by two. */
export function putParty(w: World, at: At): void {
  const b = w.bodies, [x, y] = byStore(w, at);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    b.x[s] = x - 0.7 + (s & 1) * 1.4; b.y[s] = y + (s >> 1) * 1.4; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0;
    getUp(w, s, 1);
    b.wet[s] = b.soak[s] = b.chill[s] = b.frozen[s] = 0; w.ice!.wetT[s] = 0;
  }
  forgetFalls(w);
}
/** Everybody was down: again from the stair's foot with the goblins at their places (the statues and what the crystal has had stay), or, later on, from whichever end of the quay is further from the goblins. */
function again(w: World): void {
  const b = w.bodies;
  if (harborPhase(w) !== ICE_PHASE.quay) {
    const far = (at: At): number => { const [x, y] = byStore(w, at); let d = Infinity; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) d = Math.min(d, len(b.x[i] - x, b.y[i] - y)); return d; };
    putParty(w, far(BAY.door) > far(BAY.foot) ? BAY.door : BAY.foot);
    return;
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && !b.frozen[i]) b.kind[i] = KIND.none;
  putParty(w, BAY.foot);
  lay(w);
}

function go(w: World, phase: number): void { w.ice!.state[IS.phase] = phase; w.ice!.state[IS.since] = 0; }

/** The store runs wild, and the bay freezes. */
export function callHarbor(w: World): void {
  if (!isHarbor(w) || harborPhase(w) !== ICE_PHASE.still) return;
  w.ice!.state[IS.open] = 0;
  go(w, ICE_PHASE.quay);
}

/** How far its doors are shut, 0 to 1: as far as they have been hauled, and once the store is calm they fall to by themselves, faster and faster. */
export function doorsShut(w: World, alpha = 0): number {
  const st = w.ice!.state, p = harborPhase(w), by = Math.min(1, st[IS.haul] / T(ICE.haul));
  if (p === ICE_PHASE.still) return 0;
  if (p !== ICE_PHASE.store) return p === ICE_PHASE.quay ? by : 1;
  const k = Math.max(0, Math.min(1, ((st[IS.since] + alpha) / T(1) - BAY.doors.waits) / BAY.doors.swings));
  return by + (1 - by) * k * k;
}
/** The doorway is cleared before they shut: nobody ends up in the leaves, or behind them. */
function clearDoors(w: World): void {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]), o = BAY.doors, t = w.ice!.state[IS.since] / T(1);
  if (harborPhase(w) !== ICE_PHASE.store || t < o.clears || t > o.waits + o.swings) return;
  for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && inBox(o.way, b.x[i] - ox, b.y[i] - oy)) b.y[i] = Math.min(oy + o.way[3], b.y[i] + o.out * DT);
}

/** Cold comes to everybody. */
function takeCold(w: World): void {
  const [x, y] = byStore(w, [0, 0]);
  w.ice!.state[IS.cold] = 1;
  grantRoute(w, EL.cold, ROUTE.cold);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: 1, look: EL.cold, ev: EV.infuse, text: 'cold' });
}

function tickHarbor(w: World): void {
  const st = w.ice!.state;
  if (st[IS.phase] === ICE_PHASE.still) { if (yardFirePhase(w) === YF_PHASE.out) callHarbor(w); return; }
  if (st[IS.phase] <= ICE_PHASE.crack && st[IS.laid]) keepStatues(w);
  tickRoad(w);
  if (st[IS.cold] && st[IS.cold] < T(60)) st[IS.cold]++;
  // (the sea at the outer landing rises again by this count)
  if (st[IS.phase] === ICE_PHASE.over) { if (st[IS.since] < T(60)) st[IS.since]++; if (atHarbor(w)) lastFight(w); return; }
  if (!atHarbor(w)) return; // (left alone it waits as it is)
  if (!st[IS.laid]) { if (nearest(w, ...byStore(w, [0, 0])) > BAY.lays) return; lay(w); }
  if (!st[IS.woke]) { if (!looking(w)) wake(w); return; }
  st[IS.woke]++;
  tickGust(w);
  tickSink(w);
  st[IS.down] = allDown(w) ? st[IS.down] + 1 : 0;
  if (st[IS.down] >= T(BAY.retry)) { st[IS.down] = 0; again(w); return; }
  switch (st[IS.phase]) {
    case ICE_PHASE.quay: rouse(w); walkIn(w); if (calmDown(w)) { raise(w); for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.ice!.ours[i] === 1) w.ice!.ours[i] = 3; } break;
    case ICE_PHASE.store: {
      const t = ++st[IS.since];
      if (t === T(BAY.cold)) takeCold(w);
      if (t === T(BAY.crowd)) setOut(w);
      if (t > T(BAY.crowd) && (st[IS.cast] || t >= T(ICE.waits))) go(w, ICE_PHASE.crack);
      break;
    }
    case ICE_PHASE.crack: {
      const t = ++st[IS.since];
      if (t >= T(ICE.cracks) && (t >= T(BAY.cracks) || set(w))) { breakUp(w); go(w, ICE_PHASE.swim); }
      break;
    }
    default: st[IS.since]++; if (!left(w)) { raise(w); go(w, ICE_PHASE.over); }
  }
}
/** The goblins on the floes (floes.ts). Nobody of them left, the way on is clear. */
function lastFight(w: World): void {
  const st = w.ice!.state;
  if (floesComing(w)) {
    tickSink(w);
    leaveRock(w);
    st[IS.down] = allDown(w) ? st[IS.down] + 1 : 0;
    if (st[IS.down] >= T(BAY.retry)) { st[IS.down] = 0; again(w); }
  }
  if (tickFloes(w)) { raise(w); freeRoad(w); }
}
/** A fight won gets the downed up. */
function raise(w: World): void {
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && w.bodies.downed[s]) getUp(w, s, 0.5);
  forgetFalls(w);
}

/** The wind out of the store holds a wizard who walks up the quay to half a wizard's pace: chill can slow them no further by much. */
function blow(w: World): void {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]), most = BODY.walkSpeed * BODY.pace * ICE.wind;
  if (harborPhase(w) !== ICE_PHASE.quay || !w.ice!.state[IS.laid]) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const x = b.x[i] - ox, y = b.y[i] - oy;
    if (alive(w, i) && -b.vy[i] > most && inBox(BAY.land[0], x, y) && !inBox(BAY.lee, x, y)) b.y[i] += (-b.vy[i] - most) * DT;
  }
}

/** Does one of the crowd still keep to its place out on the ice? */
const waits = (w: World, i: number): boolean => w.ice!.ours[i] === 2 && harborPhase(w) <= ICE_PHASE.crack && !(w.bodies.lastHit[i] > 0) && nearest(w, w.bodies.x[i], w.bodies.y[i], true) > BAY.nerve;
/** Is a wizard on their feet on the quay, or on the causeway's near end? */
function onQuay(w: World): boolean {
  const [ox, oy] = byStore(w, [0, 0]);
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && !w.bodies.downed[s] && inBox(BAY.quay, w.bodies.x[s] - ox, w.bodies.y[s] - oy)) return true;
  return false;
}
/**
 * Where a goblin off a floe goes while no wizard is near it and none has just hit it; undefined: for a wizard, as ever. Out in
 * the water, or on the lighthouse's rock, it makes for the nearest landing; on the quay it waits there until somebody is back.
 */
function homes(w: World, i: number): [number, number] | undefined {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]), x = b.x[i] - ox, y = b.y[i] - oy;
  if (!floesComing(w) || w.ice!.ours[i] !== 3 || (b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < T(BAY.angry)) || nearest(w, b.x[i], b.y[i], true) < BAY.nears) return undefined;
  if (x > BAY.quay[0] && !afloat(w, i)) return onQuay(w) ? undefined : [b.x[i], b.y[i]];
  // (clear of the rock first: its sides have bays that the straight way ends in)
  if (inBox(BAY.round, x, y) && x < -40) return y < 56 ? [b.x[i], oy + BAY.rock[1] - 5] : [ox + BAY.rock[2], b.y[i]];
  const to = FLOES.lands.reduce<At>((m, l) => (len(l.ashore[0] - x, l.ashore[1] - y) < len(m[0] - x, m[1] - y) ? l.ashore : m), FLOES.lands[0].ashore);
  return [ox + to[0], oy + to[1]];
}
/** Its rims are too steep for a goblin to walk off, so one that has climbed the lighthouse's rock and has nobody near jumps back into the sea; and one in the water by it, among its boulders, jumps on every 2 s. */
function leaveRock(w: World): void {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.ice!.ours[i] !== 3 || !alive(w, i) || b.frozen[i] || b.stun[i] || b.down[i] || !inBox(BAY.round, b.x[i] - ox, b.y[i] - oy)) continue;
    const swims = afloat(w, i);
    if ((swims && w.clock[0] % T(2)) || !homes(w, i)) continue;
    // to the north or the east, whichever has open water sooner
    for (let d = swims ? 3 : 1.5; d < 24; d += 0.5) {
      const to = ([[0, -d], [d, 0]] as const).find(([dx, dy]) => openWater(w, b.x[i] + dx, b.y[i] + dy) && openWater(w, b.x[i] + dx * (1 + 1 / d), b.y[i] + dy * (1 + 1 / d)));
      if (to) { leapTo(w, i, b.x[i] + to[0], b.y[i] + to[1], 0); break; }
    }
  }
}
function rest(w: World, i: number): [number, number, number?] | undefined {
  if (!ours(w, i)) return undefined;
  if (w.ice!.ours[i] === 1) return atPlace(w, i);
  if (rides(w, i) || (!atHarbor(w) && nearest(w, w.bodies.x[i], w.bodies.y[i], true) > BAY.chases)) return [w.bodies.x[i], w.bodies.y[i]];
  return waits(w, i) ? byStore(w, rowSpot(w, nth(w, i))) : homes(w, i);
}

/** Is body i one of the harbor's goblins with nobody to go for: a statue, at its place still, or on a floe? */
export const idles = (w: World, i: number): boolean => isHarbor(w) && ours(w, i) && (!!w.bodies.frozen[i] || w.ice!.ours[i] === 1 || rides(w, i) || waits(w, i));

/** Is wizard i near enough to the crystal to haul its doors to? */
export const atDoors = (w: World, i: number): boolean => { const [x, y] = byStore(w, [0, 0]); return len(w.bodies.x[i] - x, w.bodies.y[i] - y) <= BAY.haul; };
/** Wizard i's work at the doors, which are hauled to (mending.ts): the leaf on their side, by the edge it swings by, wherever that is now. */
export function doorsWork(w: World, i: number): Work | null {
  if (!isHarbor(w) || harborPhase(w) !== ICE_PHASE.quay || !canWork(w, i) || !atDoors(w, i)) return null;
  const { hinge, wide, ajar } = BAY.doors, open = ajar * (1 - doorsShut(w)), side = w.bodies.x[i] < byStore(w, [0, 0])[0] ? -1 : 1;
  const [x, y] = byStore(w, [side * (hinge[0] - wide * cosTurns(open)), hinge[1] + wide * sinTurns(open)]);
  return { x, y, el: EL.cold, k: Math.min(1, w.ice!.state[IS.haul] / T(ICE.haul)), haul: true };
}
function press(w: World, inputs: readonly PlayerInput[]): void {
  if (harborPhase(w) !== ICE_PHASE.quay) return;
  const st = w.ice!.state, had = st[IS.haul], hands = handsAt(w, inputs, atDoors);
  if (hands) st[IS.haul] = handsOn(w, had, hands);   // (a door stays where it was left)
  if (had < T(ICE.haul) && st[IS.haul] >= T(ICE.haul)) tellMended(w, ...byStore(w, [0, 0]), EL.cold, hands);
}

/** A world with the harbor among its places, over that world's own rules. */
export function withHarbor(m: Mode): Mode {
  return {
    ...m,
    iceSite: siteOf,
    state: (w, opts) => {
      m.state?.(w, opts);
      if (!w.yardFire || !hasHarbor(w.def)) return;
      w.ice = newIce();
      w.lamp = newLamp();
      w.floes = newFloes();
      w.ice.state[IS.phase] = ICE_PHASE.still; w.ice.state[IS.open] = 1;
    },
    press: (w, inputs) => { m.press?.(w, inputs); if (isHarbor(w)) { press(w, inputs); pressLamp(w, inputs); } },
    director: (w) => { m.director(w); if (isHarbor(w)) { tickHarbor(w); tickLamp(w, atHarbor(w)); } },
    late: (w) => {
      m.late?.(w);
      if (!isHarbor(w)) return;
      thawing(w);
      clearDoors(w);
      holdRoad(w); // (from above as well, where nobody is at the harbor yet)
      if (!atHarbor(w)) return;
      blow(w);
      lateFloes(w);
      lateIce(w);
      lateLamp(w);
      if ((harborPhase(w) === ICE_PHASE.store || harborPhase(w) === ICE_PHASE.crack) && w.events.some((e) => e.kind === 'cast' && e.look === EL.cold && e.who >= 0 && e.who < MAX_SEATS)) w.ice!.state[IS.cast] = 1;
    },
    feeds: (w, i, id) => (m.feeds?.(w, i, id) ?? 0) + (id === EL.cold && isHarbor(w) && harborPhase(w) !== ICE_PHASE.still && inBox(BAY.near, w.bodies.x[i] - byStore(w, [0, 0])[0], w.bodies.y[i] - byStore(w, [0, 0])[1]) ? ICE.feed : 0),
    noFreeze: (w, i) => (isHarbor(w) && justThawed(w, i)) || (m.noFreeze?.(w, i) ?? false),
    enemies: { ...m.enemies, restAt: (w, i) => (isHarbor(w) ? rest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(isHarbor(w) ? [w.ice!, w.lamp!, w.floes!] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (isHarbor(w)) iceSpawn(w, i); },
    checkpoints: beforeFreePlay(beforeFreePlay(beforeFreePlay(m.checkpoints ?? [], { id: 'harbor', name: 'The harbor: the frozen bay', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'gate')?.apply(w);
      if (isHarbor(w)) comeDown(w);
    } }), { id: 'lighthouse', name: 'The harbor: the way to the lighthouse', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'gate')?.apply(w);
      if (isHarbor(w)) baysOpen(w);
    } }), { id: 'floes', name: 'The harbor: the goblins on the floes', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'gate')?.apply(w);
      if (!isHarbor(w)) return;
      baysOpen(w);
      grantRoute(w, EL.lightning, ROUTE.lightning);
      w.lamp!.state[LS.phase] = LAMP_PHASE.mended; w.lamp!.state[LS.met] = 2;
      const [lx, ly] = lampAt(w), [sx, sy] = byStore(w, [0, 0]);
      putParty(w, [lx - sx + 3, ly - sy + 5]);
    } }),
  };
}
/** The store calm, the bay open water, and the party with Cold at the causeway's broken end. */
function baysOpen(w: World): void {
  comeDown(w);
  grantRoute(w, EL.cold, ROUTE.cold);
  const st = w.ice!.state;
  st[IS.phase] = ICE_PHASE.over; st[IS.open] = st[IS.cast] = st[IS.laid] = st[IS.woke] = 1; st[IS.heat] = ICE.casts; st[IS.look] = T(BAY.look);
  putParty(w, [BAY.land[1][0] + 4, 55]);
}
/** The party at the stair's foot, the gate open and the store wild. */
function comeDown(w: World): void {
  const { state, waved } = w.lamp!;
  state.fill(0); waved.fill(0);
  Object.assign(w.floes!, newFloes());
  gateWide(w);
  harborFolkGone(w);
  callHarbor(w);
  putParty(w, BAY.foot);
}
