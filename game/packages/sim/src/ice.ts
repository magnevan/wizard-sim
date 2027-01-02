/**
 * The harbor's ice: the bay that freezes and melts, the cold store's gusts, and who falls in. The opening plays it at the
 * harbor by its own script (harbor.ts). The one here is the grey room it was tried in (`#ice`): is laying your own ice over
 * open water good to do, and does freezing what is wet feel like the answer?
 *
 *   QUAY   the bay is frozen, and goblins walk in over it in three small groups. The cold store breathes out every few
 *          seconds: a white front that chills everybody it passes, so Water freezes them.
 *   STORE  they are down. X at the cold store gives the party Cold; the gusts stop.
 *   CRACK  somebody has cast Cold (or 20 s went by): goblins set out over the ice, and it breaks under them.
 *   SWIM   they swim for the quay and climb out in rows, soaked.
 *   OVER   open water with a gap in the causeway. A wizard on the islet has crossed; X there starts over.
 *
 * The bay is floor like any other, marked cell by cell (iceSite). What a point of it holds comes from two things: the whole bay's state
 * (frozen or open) and the live floor cells that differ from it, SURF.floe (your own ice on open water) and SURF.hole
 * (melted through the frozen sheet). They live in the floor's sparse list (surf-state.ts), so rollback saves them and a
 * tick ages only the lit ones. Unlike SURF.ice they chill nobody. why: code/2026-12-23-bay-surface
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { BODY, CELL, STATUS, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { castOnFloes, rides } from './floes';
import { castOnStraw } from './straw';
import { warm } from './guards';
import { castOnWater } from './wade';
import { addChill, douse, drench, tryFreeze } from './hit';
import { BTN, type PlayerInput } from './input';
import type { Mode } from './mode';
import type { RoomDef } from './room';
import { ROUTE, grantRoute } from './route';
import { clearHands } from './battery';
import { getUp } from './rally';
import { spawnEnemy } from './spawn';
import { cellAt, touchFloor } from './surfaces';
import { liveAdd } from './surf-state';
import { WALL } from './compile';
import { workAdd } from './work';
import { DT, EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, SURF, TERRAIN, alive, concMax, runeMax, unlock, type Ice, type World } from './world';

export const ICE = {
  /** The cold store's door, where X gives Cold, and u from it that X reaches; and where the gusts come from. */
  store: [20, -20.5], reach: 3, breath: [20, -26],
  /** s between gusts, before the first, seen coming for, and how fast the front runs, u/s. */
  gustEvery: 6, firstGust: 5, tell: 1, gustPace: 40,
  /** One-rune Cold hits a gust is worth. It does no damage. */
  gustChill: 1,
  /** s after thawing that a wizard can't be frozen again. */
  thawed: 20,
  /** Goblins walk in over the ice until the store is calm: how many may be out at once for one wizard, more a wizard past the first, and s between two of them. A frozen one counts. */
  walkers: [8, 3], every: 4,
  /** Where the first of them are as you come: x, and u of quay they are spread over, up from the first. And u off to the side the next ones come from. */
  waiting: [14, 4, 20], off: 24,
  /** s a frozen goblin has left at least until the ice breaks, so it never thaws before. */
  stays: 1,
  /** The share of their pace a wizard keeps on the quay walking up into the wind, while the store is wild. */
  wind: 0.5,
  /** The crystal in the store. Fire calms it: so many casts that reach it, s apart at least, with a wizard this near. Or s of hauling its shutters to by hand, everybody's together. */
  crystal: [20, -22.7], casts: 3, between: 4, by: 6, haul: 12,
  /** s before the ice breaks by itself once somebody has Cold, and s it cracks before it goes. */
  waits: 20, cracks: 2,
  /** The goblins it goes under: rows, how many in one for one wizard and more a wizard past the first, the first row's x, u between rows and between goblins. */
  rows: 3, row: [4, 1], rowFrom: 3, rowGap: 4.5, abreast: 1.3, rowY: 9,
  /** Your ice: u from a wizard on their feet within which it stays, s it lasts after that, and the last s of those it shows cracks. */
  near: 3, lasts: 4, fails: 1.5,
  /** s a melted hole stays open in the frozen bay, if no gust closes it first. */
  hole: 12,
  /** u round a wizard out on the bay as it breaks up that holds. */
  spared: 2.5,
  /** u a body's middle may be past an edge before it goes in. */
  slack: 0.35,
  /** s a wizard is in the water, u/s it carries them at most (so longer from far out), the damage falling in does, and u/s a goblin swims. */
  dunk: 0.9, carry: 22, hurt: 5, swim: 1.6,
  /** u round a body frozen in open water that freezes with it. */
  block: 1,
  /** Runes a second into Cold by the bay, on top of its share of the usual refill, once you have it. */
  feed: 0.5,
} as const;

/** What of the floor is land, as boxes [x0, y0, x1, y1]: the quay, the causeway up to its gap, and the islet. The rest is bay. */
export const LAND = [[13, -24, 48, 24], [1, -2, 13, 2], [-27, -7, -15, 7]] as const;
/** The gap a wizard crosses: x from and to. */
export const GAP = [1, -15] as const;

/** `still`: before the store runs wild (the opening's harbor only). */
export const ICE_PHASE = { quay: 0, store: 1, crack: 2, swim: 3, over: 4, still: 5 } as const;
/** w.ice.state slots. */
export const IS = {
  phase: 0,
  /** Ticks to the next gust, and since the last began plus one (0: none yet). */
  gust: 1, front: 2,
  /** Goblins that have walked in, and ticks since the last did (or since the phase began). */
  came: 3, since: 4,
  /** 1 once the bay is open water. */
  open: 5,
  /** 1 once somebody has crossed. */
  crossed: 6,
  /** Fire casts the crystal has had, ticks before the next can count, and ticks of hauling. */
  heat: 7, warmT: 8, haul: 9,
  /** The opening's harbor only (harbor.ts): the first goblins stand there; ticks since they woke (0: not yet); ticks with everybody down. */
  laid: 10, woke: 11, down: 12,
  /** 1 once somebody has cast Cold since it came. */
  cast: 13,
  /** The harbor's storm (storm.ts): ticks since its newest wave set out, and waves before that one. */
  wave: 14, waves: 15,
  /** The harbor only: ticks since the first wizard came down the stair (0: nobody yet), which the view's look round runs on; and ticks since the rocks on the haul road went (0: they lie there). */
  look: 16, road: 17,
  /** The harbor only: ticks the look round has waited for a gap; and ticks since Cold came (0: not yet). */
  waits: 18, cold: 19,
} as const;

export const newIce = (): Ice => ({
  state: new Int32Array(20), wetT: new Int32Array(MAX_BODIES), outT: new Int32Array(MAX_BODIES), outX: new Float64Array(MAX_BODIES), outY: new Float64Array(MAX_BODIES), dryX: new Float64Array(MAX_SEATS).fill(Infinity), dryY: new Float64Array(MAX_SEATS).fill(Infinity), thaw: new Int32Array(MAX_SEATS), blown: new Uint8Array(MAX_BODIES), ours: new Uint8Array(MAX_BODIES), spot: new Uint8Array(MAX_BODIES),
});

export type Box = readonly [number, number, number, number];
export const inBox = ([x0, y0, x1, y1]: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
export const onLand = (x: number, y: number): boolean => LAND.some((r) => inBox(r, x, y));

/** A room's bay and what stands by it. It follows from the map alone, so it isn't state. */
export interface IceSite {
  /** The land the water puts a wizard out on. */
  readonly land: readonly Box[];
  /** What the bay, the gusts and the store reach: nothing outside is looked at. */
  readonly near: Box;
  /** Where no gust blows, if anywhere. */
  readonly lee?: Box;
  /** Where the gusts come from, how far they run, and the one-rune Cold hits one is worth to an enemy (a wizard: ICE.gustChill). */
  readonly breath: readonly [number, number]; readonly runs: number; readonly chill: number;
  /** The crystal's place, which all else is counted from; the round of it that a cast of Fire has to touch (x, y, u); and how near its place the wizard has to be. */
  readonly crystal: readonly [number, number]; readonly gem: readonly [number, number, number]; readonly by: number;
  /** s a wizard's own ice lasts with nobody near it. */
  readonly lasts: number;
  /** Something else that Water and Fire do something to: its middle, u round it that they have to touch, and what they do. */
  readonly core?: { readonly x: number; readonly y: number; readonly r: number; readonly touch: (w: World, el: number) => void; readonly wakes: (w: World) => boolean };
  /** Land with no way off it on foot yet: whoever went into the water from there comes out elsewhere. */
  readonly cutOff?: (w: World, x: number, y: number) => boolean;
  /** Land over the water that it puts a wizard out on as well, once they may be there. */
  readonly beyond?: (w: World) => Box | undefined;
  /** Per floor cell: 0 no bay, 1 bay, 2 bay the ice never reaches (open water even while the rest is frozen). */
  readonly bay: Uint8Array;
}

function greySite(def: RoomDef): IceSite {
  const gw = Math.round(def.w / CELL), bay = new Uint8Array(gw * Math.round(def.h / CELL));
  for (let c = 0; c < bay.length; c++) bay[c] = onLand(((c % gw) + 0.5) * CELL - def.w / 2, (Math.floor(c / gw) + 0.5) * CELL - def.h / 2) ? 0 : 1;
  return { land: LAND, near: [-1e6, -1e6, 1e6, 1e6], breath: ICE.breath, runs: 75, chill: ICE.gustChill, crystal: ICE.crystal, gem: [ICE.crystal[0], ICE.crystal[1], 0], by: ICE.by, lasts: ICE.lasts, bay };
}
const sites: [RoomDef, IceSite][] = [];
/** This world's bay. Only for a world that has w.ice. */
export function iceSite(w: World): IceSite {
  for (const [def, site] of sites) if (def === w.def) return site;
  const site = w.mode.iceSite?.(w.def) ?? greySite(w.def);
  sites.push([w.def, site]);
  return site;
}

const middle = (w: World, c: number): [number, number] => [((c % w.dims.gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / w.dims.gw) + 0.5) * CELL - w.dims.h / 2];

/** Is there open water at (x, y)? */
export function openWater(w: World, x: number, y: number): boolean {
  const c = cellAt(w, x, y);
  const m = w.ice && c >= 0 ? iceSite(w).bay[c] : 0;
  if (!m) return false;
  return m === 2 || w.ice!.state[IS.open] ? w.surf.kind[c] !== SURF.floe : w.surf.kind[c] === SURF.hole;
}

/** Is body i in the water: over it, with nothing solid within ICE.slack to stand on? */
export function afloat(w: World, i: number): boolean {
  const x = w.bodies.x[i], y = w.bodies.y[i], s = ICE.slack;
  return openWater(w, x, y) && openWater(w, x + s, y) && openWater(w, x - s, y) && openWater(w, x, y + s) && openWater(w, x, y - s);
}

/**
 * An element on cell `c` of the bay: Cold freezes open water and Fire melts ice, and nothing else keeps there.
 * False where the cell is no bay (surfaces.ts touchFloor carries on).
 */
export function touchBay(w: World, c: number, el: number): boolean {
  const o = iceSite(w);
  if (el === EL.fire && (c === cellAt(w, o.gem[0], o.gem[1]) || (o.gem[2] && nearGem(w, o, c)))) warmCrystal(w);
  if (o.core && (el === EL.water || el === EL.fire)) { const [x, y] = middle(w, c); if (len(x - o.core.x, y - o.core.y) <= o.core.r) o.core.touch(w, el); }
  if (!o.bay[c]) return false;
  const s = w.surf, open = o.bay[c] === 2 || w.ice!.state[IS.open];
  const next = el === EL.cold ? (open ? SURF.floe : SURF.none) : el === EL.fire ? (open ? SURF.none : SURF.hole) : s.kind[c];
  if (next && !s.kind[c]) liveAdd(w, c);
  if (next !== s.kind[c] || el === EL.cold) s.life[c] = next === SURF.floe ? T(o.lasts) : next === SURF.hole ? T(ICE.hole) : 0;
  s.kind[c] = next;
  return true;
}

const nearGem = (w: World, o: IceSite, c: number): boolean => { const [x, y] = middle(w, c); return len(x - o.gem[0], y - o.gem[1]) <= o.gem[2]; };

/** Does a cast touch a round thing, r u about (x, y)? */
export const touches = (inside: (px: number, py: number) => boolean, x: number, y: number, r: number): boolean =>
  inside(x, y) || RINGS.some((k) => RIM.some(([rx, ry]) => inside(x + rx * r * k, y + ry * r * k)));

/** A cast that may touch a barn's straw (straw.ts), the site's `core`, or the cold store's crystal with Fire: Water or Fire, not both, and no healing Fire. `flame`: what it reaches of the crystal, if that is less than `inside`. `share`: of a whole cast's heat, for one that is held (floes.ts). */
export function castOnCore(w: World, counts: Uint8Array, at: number, inside: (px: number, py: number) => boolean, flame = inside, share = 1): void {
  if (w.straw) castOnStraw(w, counts, at, inside, share);
  if (!w.ice) return;
  castOnFloes(w, counts, at, inside, share);
  const { core, gem } = iceSite(w), water = counts[at * N_EL + EL.water - 1] > 0, fire = counts[at * N_EL + EL.fire - 1] > 0;
  if (water === fire || (fire && counts[at * N_EL + EL.life - 1])) return;
  if (fire && touches(flame, ...gem)) warmCrystal(w);
  if (core && touches(inside, core.x, core.y, core.r)) core.touch(w, water ? EL.water : EL.fire);
}

/** Does the site's `core` set off a glyph of elements `els` at `k`: Water it can still be put out with, `off` u or less from its edge? */
export function coreWakes(w: World, els: Uint8Array, k: number, off: (x: number, y: number) => number): boolean {
  const core = w.ice && iceSite(w).core;
  return !!core && els[k * N_EL + EL.water - 1] > 0 && !els[k * N_EL + EL.fire - 1] && core.wakes(w) && off(core.x, core.y) <= core.r;
}

/** A cast that touches the bay without laying a floor (a ring, a spray, a burst): what it carries reaches the cells round (x, y) that `inside` holds. */
export function castOnBay(w: World, counts: Uint8Array, at: number, x: number, y: number, r: number, inside: (px: number, py: number) => boolean, flame = inside, share = 1): void {
  if (w.terrain.depth.length) castOnWater(w, counts, at, x, y, r, inside);
  if (w.straw) castOnStraw(w, counts, at, inside, share);
  if (!w.ice) return;
  const o = iceSite(w), [x0, y0, x1, y1] = o.near;
  if (x + r < x0 || x - r > x1 || y + r < y0 || y - r > y1) return;
  const has = (e: number): boolean => counts[at * N_EL + e - 1] > 0, el = has(EL.fire) ? (has(EL.water) ? 0 : EL.fire) : has(EL.cold) || has(EL.ice) ? EL.cold : 0;
  castOnCore(w, counts, at, inside, flame, share);
  // healing fire warms your friends, not the ice they stand on
  if (!el || (el === EL.fire && has(EL.life))) return;
  workAdd('bay cast cells', Math.ceil((2 * r) / CELL) * Math.ceil((2 * r) / CELL));
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const c = cellAt(w, x + gx, y + gy);
    if (c < 0 || !o.bay[c]) continue;
    const [px, py] = middle(w, c);
    if (inside(px, py)) touchFloor(w, c, el);
  }
}

/** Ice round (x, y), whoever made it. */
export function freezeRound(w: World, x: number, y: number, r: number): void {
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const c = gx * gx + gy * gy <= r * r ? cellAt(w, x + gx, y + gy) : -1;
    if (c >= 0) touchBay(w, c, EL.cold);
  }
}

/** Where the water puts wizard i out: back where they went in, while that holds them; else the nearest edge. (By the nearest edge alone, whoever teleported past the middle of a gap would come out beyond it.) */
function wayOut(w: World, i: number): [number, number] {
  const { dryX, dryY } = w.ice!, x = dryX[i], y = dryY[i];
  return x < Infinity && !openWater(w, x, y) && !iceSite(w).cutOff?.(w, x, y) ? [x, y] : nearestEdge(w, w.bodies.x[i], w.bodies.y[i]);
}

/** The nearest place out of the water from (x, y): land or ice, a little in from its edge. */
export function nearestEdge(w: World, x: number, y: number): [number, number] {
  let best = Infinity, bx = x, by = y;
  const offer = (px: number, py: number): void => { const d = len(px - x, py - y); if (d < best - 1e-9) { best = d; bx = px; by = py; } };
  const ashore = ([x0, y0, x1, y1]: Box): void => offer(Math.max(x0 + 0.5, Math.min(x1 - 0.5, x)), Math.max(y0 + 0.5, Math.min(y1 - 0.5, y)));
  for (const b of iceSite(w).land) ashore(b);
  const far = iceSite(w).beyond?.(w);
  if (far) ashore(far);
  if (w.ice!.state[IS.open] || iceSite(w).bay[cellAt(w, x, y)] === 2) {
    // (the list's order isn't state: cells equally near go by their number)
    let c0 = -1;
    for (let k = 0; k < w.live.n; k++) {
      const c = w.live.cells[k];
      if (w.surf.kind[c] !== SURF.floe) continue;
      const [px, py] = middle(w, c), d = len(px - x, py - y);
      if (d < best - 1e-9 || (c0 >= 0 && d <= best + 1e-9 && c < c0)) { best = Math.min(best, d); bx = px; by = py; c0 = c; }
    }
  }
  if (!w.ice!.state[IS.open]) {
    // a hole in the sheet, or its edge: the nearest whole cell round about
    for (let r = CELL; r < 12 && best > r; r += CELL) for (let k = 0; k < 16; k++) {
      const px = x + RIM[k][0] * r, py = y + RIM[k][1] * r;
      if (cellAt(w, px, py) >= 0 && !openWater(w, px, py) && !iceSite(w).cutOff?.(w, px, py)) offer(px, py);
    }
  }
  return [bx, by];
}
/** The rings, as shares of its radius, on which a round place is looked over: close enough together that no cast fits between them. */
const RINGS = [0.25, 0.5, 0.75, 1] as const;
/** Sixteen ways round, near enough evenly, with exact numbers only. */
const RIM: readonly (readonly [number, number])[] = [[1, 0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92], [0, 1], [-0.38, 0.92], [-0.71, 0.71], [-0.92, 0.38], [-1, 0], [-0.92, -0.38], [-0.71, -0.71], [-0.38, -0.92], [0, -1], [0.38, -0.92], [0.71, -0.71], [0.92, -0.38]];

const seats = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
const foes = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) n++; return n; };
/** Something falls into the water at (x, y), or steam bursts there. */
export const splashAt = (w: World, x: number, y: number, amount?: number): void => { w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: amount ?? 1, look: EL.water }); };

/** The front of the gust under way, u from where it comes from: [behind, ahead] this tick, or undefined. */
export function gustFront(w: World): [number, number] | undefined {
  const t = w.ice!.state[IS.front];
  return t && t * DT * ICE.gustPace < iceSite(w).runs ? [(t - 1) * DT * ICE.gustPace, t * DT * ICE.gustPace] : undefined;
}
/** How far along the warning before a gust is, 0..1. */
export const gustTell = (w: World): number => (w.ice!.state[IS.phase] <= ICE_PHASE.store ? Math.max(0, 1 - w.ice!.state[IS.gust] / T(ICE.tell)) : 0);

export function tickGust(w: World): void {
  const o = iceSite(w), st = w.ice!.state, b = w.bodies;
  if (st[IS.front]) st[IS.front]++;
  if (st[IS.phase] <= ICE_PHASE.store && --st[IS.gust] <= 0) { st[IS.gust] = T(ICE.gustEvery); st[IS.front] = 1; w.ice!.blown.fill(0); }
  const front = gustFront(w);
  if (!front) return;
  const [ox, oy] = o.breath, from = (x: number, y: number): number => len(x - ox, y - oy), blown = w.ice!.blown;
  for (let i = 0; i < b.kind.length; i++) {
    // once each, however they run with it or against it; the harbor's people are used to it
    if (!alive(w, i) || b.kind[i] === KIND.ally || blown[i] || from(b.x[i], b.y[i]) >= front[1] || !inBox(o.near, b.x[i], b.y[i])) continue;
    blown[i] = 1;
    if (o.lee && inBox(o.lee, b.x[i], b.y[i])) continue;
    if (i < MAX_SEATS && warm(w, i)) continue;
    b.burn[i] = 0;
    addChill(w, i, (i < MAX_SEATS ? ICE.gustChill : o.chill) * STATUS.chillPerRune * (ARCHETYPES[b.arch[i]]?.coldMult ?? 1));
    tryFreeze(w, i);
  }
  for (let k = 0; k < w.live.n; k++) {
    const c = w.live.cells[k];
    const d = w.surf.kind[c] === SURF.hole ? from(...middle(w, c)) : -1;
    if (d >= front[0] && d < front[1]) touchBay(w, c, EL.cold);
  }
}

/**
 * Goblins walk in over the ice, a few out at once, for as long as the store is wild.
 * why: code/2026-12-23-walk-into-the-wind
 */
function walkIn(w: World): void {
  const st = w.ice!.state, b = w.bodies, most = ICE.walkers[0] + ICE.walkers[1] * (seats(w) - 1), [x0, y0, span] = ICE.waiting;
  let front = 0, lead = -1;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard && (lead < 0 || b.y[i] < b.y[lead])) lead = i;
  if (lead >= 0) front = b.y[lead];
  if (!st[IS.came]) for (; st[IS.came] < most; st[IS.came]++) spawnEnemy(w, ARCH.swarmer, x0 - (st[IS.came] % 3) * 2, y0 - (st[IS.came] * span) / most);
  else if (++st[IS.since] >= T(ICE.every) && foes(w) < most) {
    // from out of sight, a little ahead of whoever is furthest on
    if (spawnEnemy(w, ARCH.swarmer, ICE.store[0] - ICE.off, Math.max(-w.dims.h / 2 + 1, front - 3 - (st[IS.came] % 4) * 2)) >= 0) st[IS.came]++;
    st[IS.since] = 0;
  }
  calmDown(w);
}

/** The crystal settles between casts, and once it has had enough of them, or of hauling, the store is calm: no more gusts. */
export function calmDown(w: World): boolean {
  const st = w.ice!.state;
  if (st[IS.warmT]) st[IS.warmT]--;
  if (st[IS.heat] < ICE.casts && st[IS.haul] < T(ICE.haul)) return false;
  st[IS.phase] = ICE_PHASE.store; st[IS.gust] = T(9999); st[IS.since] = 0;
  return true;
}

/** Who is frozen stays so until the ice breaks. */
export function keepStatues(w: World): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (alive(w, i) && b.frozen[i]) { b.frozen[i] = Math.max(b.frozen[i], T(ICE.stays)); b.iced[i] = 0; } // (the store holds them, so it doesn't tire them)
}

/** Fire has reached the crystal. */
function warmCrystal(w: World): void {
  const st = w.ice!.state, b = w.bodies, { crystal: [x, y], by } = iceSite(w);
  if (st[IS.phase] !== ICE_PHASE.quay || st[IS.warmT]) return;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && !b.downed[i] && len(b.x[i] - x, b.y[i] - y) <= by) {
    st[IS.heat]++; st[IS.warmT] = T(ICE.between);
    splashAt(w, x, y, 1);
    return;
  }
}

/** The goblins the ice goes under, out on it in rows: fewer by whoever is left of those before, frozen or not, but always one row. */
function setOut(w: World): void {
  const abreast = ICE.row[0] + ICE.row[1] * (seats(w) - 1), count = Math.max(abreast, abreast * ICE.rows - foes(w));
  for (let n = 0; n < count; n++) {
    const r = Math.floor(n / abreast), k = n % abreast;
    spawnEnemy(w, ARCH.swarmer, ICE.rowFrom - r * ICE.rowGap, ICE.rowY + (k - (abreast - 1) / 2) * ICE.abreast);
  }
}

/** The whole sheet goes, but for a piece under each wizard out on it. */
export function breakUp(w: World): void {
  const b = w.bodies, s = w.surf;
  for (let k = 0; k < w.live.n; k++) { const c = w.live.cells[k]; if (s.kind[c] === SURF.hole) { s.kind[c] = SURF.none; s.life[c] = 0; } }
  w.ice!.state[IS.open] = 1;
  // the statues thaw with it, soaked
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (alive(w, i) && b.frozen[i]) { b.frozen[i] = b.iced[i] = 0; drench(w, i); } // (held by the cold store, so not worn out by it)
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) freezeRound(w, b.x[i], b.y[i], ICE.spared);
}

/** Your ice stays while a wizard on their feet is near it; what nobody is near runs out (surfaces.ts ages it). */
function keepIce(w: World): void {
  const b = w.bodies, s = w.surf, { lasts } = iceSite(w), up: number[] = [];
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard && !b.downed[i]) up.push(i);
  workAdd('bay cells', w.live.n * up.length);
  for (let k = 0; k < w.live.n; k++) {
    const c = w.live.cells[k];
    if (s.kind[c] !== SURF.floe) continue;
    const [x, y] = middle(w, c);
    if (up.some((i) => len(b.x[i] - x, b.y[i] - y) <= ICE.near)) s.life[c] = T(lasts);
  }
}

/** Ticks before the water puts wizard i out. */
export const dunkLeft = (w: World, i: number): number => w.ice!.outT[i] - w.ice!.wetT[i];

/** Who is in the water: a goblin swims on, slowly; a wizard is back at the nearest edge within ICE.dunk s. */
function tickWater(w: World): void {
  const b = w.bodies, ice = w.ice!;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i)) { ice.wetT[i] = 0; continue; }
    if (b.frozen[i]) {
      if (afloat(w, i) && !rides(w, i)) freezeRound(w, b.x[i], b.y[i], ICE.block);
      ice.wetT[i] = 0;
      continue;
    }
    if (i < MAX_SEATS && ice.wetT[i]) {
      const left = dunkLeft(w, i);
      ice.wetT[i]++;
      b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
      if (left <= 0) { b.x[i] = ice.outX[i]; b.y[i] = ice.outY[i]; ice.wetT[i] = 0; continue; }
      b.x[i] += (ice.outX[i] - b.x[i]) / left; b.y[i] += (ice.outY[i] - b.y[i]) / left;
      drench(w, i); douse(w, i);
      continue;
    }
    // (one on a floe, or in the air off it, isn't in the water: floes.ts)
    if (rides(w, i) || !afloat(w, i)) { ice.wetT[i] = 0; if (i < MAX_SEATS && !openWater(w, b.x[i], b.y[i])) { ice.dryX[i] = b.x[i]; ice.dryY[i] = b.y[i]; } continue; }
    if (!ice.wetT[i]) {
      splashAt(w, b.x[i], b.y[i], 1.2);
      if (i < MAX_SEATS) {
        [ice.outX[i], ice.outY[i]] = wayOut(w, i);
        ice.outT[i] = Math.max(T(ICE.dunk), Math.ceil(len(ice.outX[i] - b.x[i], ice.outY[i] - b.y[i]) / (ICE.carry * DT)));
        // funny, not a punishment: it never puts anybody down
        b.hp[i] = Math.max(Math.min(1, b.hp[i]), b.hp[i] - ICE.hurt);
      }
    }
    ice.wetT[i]++;
    drench(w, i); douse(w, i);
    if (i >= MAX_SEATS) {
      const v = len(b.vx[i], b.vy[i]), back = v > ICE.swim * BODY.pace ? (1 - (ICE.swim * BODY.pace) / v) * DT : 0;
      b.x[i] -= b.vx[i] * back; b.y[i] -= b.vy[i] * back;
    }
  }
}

/** The wind down the quay holds back a wizard who walks up it; goblins, low and used to it, it doesn't. */
function blow(w: World): void {
  const b = w.bodies;
  if (w.ice!.state[IS.phase] !== ICE_PHASE.quay) return;
  for (let i = 0; i < MAX_SEATS; i++) if (alive(w, i) && b.vy[i] < 0 && b.x[i] > LAND[0][0]) b.y[i] -= b.vy[i] * (1 - ICE.wind) * DT;
}

/** How long each wizard can't be frozen again. */
export function thawing(w: World): void {
  for (let i = 0; i < MAX_SEATS; i++) w.ice!.thaw[i] = w.bodies.frozen[i] ? T(ICE.thawed) : Math.max(0, w.ice!.thaw[i] - 1);
}

/** Last in a step: the water and the ice take everyone where they ended up. */
export function lateIce(w: World): void {
  keepIce(w);
  tickWater(w);
}

export const atStore = (w: World, i: number): boolean => len(w.bodies.x[i] - ICE.store[0], w.bodies.y[i] - ICE.store[1]) <= ICE.reach;
export const onIslet = (w: World, i: number): boolean => { const [x0, y0, x1, y1] = LAND[2], x = w.bodies.x[i], y = w.bodies.y[i]; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };

export function tickIce(w: World): void {
  const st = w.ice!.state;
  tickGust(w);
  if (st[IS.phase] <= ICE_PHASE.crack) keepStatues(w);
  switch (st[IS.phase]) {
    case ICE_PHASE.quay: walkIn(w); break;
    case ICE_PHASE.crack:
      if (++st[IS.since] === 1) setOut(w);
      if (st[IS.since] >= T(ICE.cracks)) { breakUp(w); st[IS.phase] = ICE_PHASE.swim; st[IS.since] = 0; }
      break;
    case ICE_PHASE.swim: if (++st[IS.since] > 1 && !foes(w)) st[IS.phase] = ICE_PHASE.over; break;
    default: break;
  }
  if (st[IS.phase] === ICE_PHASE.store && w.party!.pools[EL.cold - 1]) {
    let cast = false;
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.seats.runes[i * N_EL + EL.cold - 1] < 0.5) cast = true;
    if (++st[IS.since] >= T(ICE.waits) || cast) { st[IS.phase] = ICE_PHASE.crack; st[IS.since] = 0; }
  }
  if (st[IS.open]) for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && onIslet(w, i)) st[IS.crossed] = 1;
}

/** Cold, from the store: the gusts stop. */
function takeCold(w: World): void {
  const st = w.ice!.state;
  grantRoute(w, EL.cold, 1);
  st[IS.since] = 0;
  w.events.push({ tick: w.clock[0], kind: 'fizzle', who: -1, x: ICE.store[0], y: ICE.store[1], ev: EV.wiped, text: 'Cold' });
}

const canHaul = (w: World, i: number): boolean => !w.bodies.downed[i] && !w.bodies.frozen[i] && !w.bodies.stun[i] && !w.bodies.down[i];

export function icePress(w: World, inputs: readonly PlayerInput[]): void {
  const st = w.ice!.state, s = w.seats;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (inputs[i] && s.active[i] && inputs[i].buttons & BTN.use && st[IS.phase] === ICE_PHASE.quay && atStore(w, i) && canHaul(w, i)) st[IS.haul]++;
    if (!inputs[i] || !s.active[i] || !(inputs[i].buttons & BTN.use) || s.prevButtons[i] & BTN.use) continue;
    if (st[IS.phase] === ICE_PHASE.store && !w.party!.pools[EL.cold - 1] && atStore(w, i)) { takeCold(w); return; }
    if (st[IS.phase] === ICE_PHASE.over && st[IS.crossed] && onIslet(w, i)) { restart(w); return; }
  }
}

/** The runes the party has at the harbor, one of each, before Cold. */
function runes(w: World): void {
  for (const el of [EL.life, EL.fire, EL.water]) grantRoute(w, el, 1);
  grantRoute(w, EL.shield, ROUTE.shield);
}

export function layIce(w: World): void { runes(w); w.ice!.state[IS.gust] = T(ICE.firstGust); }

function restart(w: World): void {
  const b = w.bodies, s = w.surf;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) b.kind[i] = KIND.none;
  for (let k = 0; k < w.live.n; k++) { const c = w.live.cells[k]; s.kind[c] = SURF.none; s.life[c] = 0; }
  w.zones.type.fill(0); w.missiles.alive.fill(0);
  for (let k = 0; k < MAX_WALLS; k++) if (w.walls.owner[k] !== TERRAIN) w.walls.type[k] = WALL.none;
  w.ice!.state.fill(0); w.ice!.wetT.fill(0); w.ice!.thaw.fill(0); w.ice!.blown.fill(0);
  w.party!.pools[EL.cold - 1] = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i]) continue;
    b.x[i] = w.starts[i][0]; b.y[i] = w.starts[i][1]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    getUp(w, i, 1); clearHands(w, i); b.wet[i] = b.soak[i] = 0;
    for (let e = 1; e <= N_EL; e++) w.seats.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    w.seats.conc[i] = concMax(w, i);
  }
  layIce(w);
}

/** Starts part-way: at the store with the first fight won, or by the gap with the bay open. */
function skipTo(w: World, over: boolean): void {
  const st = w.ice!.state, b = w.bodies;
  st[IS.phase] = ICE_PHASE.store; st[IS.gust] = T(9999);
  if (over) { takeCold(w); breakUp(w); st[IS.phase] = ICE_PHASE.over; }
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { b.x[i] = (over ? 10 : ICE.store[0] + 4) + (i >> 1) * 1.4; b.y[i] = (over ? -0.7 : ICE.store[1] + 5) + (i & 1) * 1.4; }
}

export const justThawed = (w: World, i: number): boolean => i < MAX_SEATS && w.ice!.thaw[i] > 0;
/** A body come in is dry, and a gust already past it isn't for it. */
export function iceSpawn(w: World, i: number): void {
  const f = gustFront(w), b = w.bodies, ice = w.ice!, [x, y] = iceSite(w).breath;
  ice.wetT[i] = ice.ours[i] = ice.spot[i] = 0;
  if (w.floes) w.floes.on[i] = w.floes.air[i] = 0;
  ice.blown[i] = f && len(b.x[i] - x, b.y[i] - y) < f[1] ? 1 : 0;
}

export const ICE_MODE: Mode = {
  id: 'ice',
  campaign: true,
  state: (w) => { w.ice = newIce(); unlock(w, EL.sigil, ROUTE.sigil); },
  setup: (w) => layIce(w),
  press: icePress,
  director: tickIce,
  late: (w) => { thawing(w); blow(w); lateIce(w); },
  noFreeze: justThawed,
  feeds: (w, _i, id) => (id === EL.cold ? ICE.feed : 0),
  pools: (w) => [w.ice!],
  onSpawn: iceSpawn,
  checkpoints: [
    { id: 'start', name: 'The quay', apply: () => {} },
    { id: 'cold', name: 'Take Cold', apply: (w) => skipTo(w, false) },
    { id: 'gap', name: 'The gap in the causeway', apply: (w) => skipTo(w, true) },
  ],
};
