/**
 * "The lake" on its land (land-tales.ts `lake`): the lake that brass arms hold open (lake.ts), with the Landlord in it (landlord.ts), as one stop
 * among a land's others. He is there while somebody is near, begins once they are in his square, and lets off when all of them have gone: the round
 * starts over then, and his wounds stay. Whoever sends him more tenants does it from the yard on the shore, so with that beaten fewer come.
 * Once he is beaten the arms are back, and the lake draws back from the square until all of it is dry.
 * why: code/2026-12-29-a-fight-room-on-a-land
 */
import { marker, type FolkLine } from './folk';
import { len } from './geom';
import { ARM, DRY, LAKE, holdAtWater, lakeX, lakeY, layDisc, newLake, openTo, setArm, squareX, squareY, tickLake } from './lake';
import { LORD, clearLandlord, holdLandlord, isLandlord, landlordNow, landlordRested, landlordRests, landlordSafe, leftAlone, newLandlord, setLandlord, tenantTarget, tickLandlord } from './landlord';
import { tickDen, withDen } from './den';
import { knollLine, roadLong, tickKnoll, withKnoll } from './knoll';
import type { Mode } from './mode';
import { markerOf } from './room';
import { tickPike, withPike } from './pike';
import { quarrelLine, withTenants } from './tenants';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { MAX_SEATS, type World } from './world';

export const LAKESIDE = {
  /** u from the square's middle: that somebody has to be for him to be there; that they are in his square; that a round he has begun goes on; and that a later round begins. */
  near: 74, begins: 14, fights: 54, comes: 32,
  /** u from the lake's middle beyond which nobody has to do with its water. */
  water: 130,
  /** u/s that the lake draws back from the square, once he is beaten. */
  drains: 7,
  /** s from the fight's start that Reidar calls from the church tower. */
  calls: 5,
  /** u from him, once he is beaten, that nobody sees him go. */
  unseen: 40,
} as const;

export const inLakeTale = (w: World): boolean => !!w.lake && !!w.trip && !!marker(w, 'tale-lake');
/** Is somebody within `d` u of the square's middle? */
function bySquare(w: World, d: number): boolean {
  const b = w.bodies, x = squareX(w), y = squareY(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - x, b.y[s] - y) < d) return true;
  return false;
}
/** Is he about, with somebody to fight? */
const lordOn = (w: World): boolean => { const n = landlordNow(w)!; return !landlordRested(w) && n.does !== LORD.beaten && (n.does !== LORD.quiet || n.round > 0); };
/** How the lake's stop stands (STOP_PHASE), by his fight. */
export function lakePhase(w: World): number {
  const n = landlordNow(w)!;
  return n.does === LORD.beaten ? STOP_PHASE.won : lordOn(w) ? STOP_PHASE.fight : landlordRested(w) ? STOP_PHASE.ahead : STOP_PHASE.laid;
}
/** Would somebody at a point be in his fight? */
export const lakeFight = (w: World, x: number, y: number): boolean => inLakeTale(w) && lordOn(w) && len(x - squareX(w), y - squareY(w)) < LAKESIDE.fights;
/** Is the lake, or its fight, anything to one of these seats? In the test room it is to all. */
export const nearLake = (w: World, seats: readonly number[]): boolean => !!w.lake && (!w.trip || seats.some((s) => len(w.bodies.x[s] - lakeX(w, 0), w.bodies.y[s] - lakeY(w, 0)) < LAKESIDE.near));
/** Everybody was down there: the round begins again once they are back. */
export const lakeAgain = (w: World): void => { if (inLakeTale(w) && landlordNow(w)!.does !== LORD.beaten) landlordRests(w); };

/** Who calls from the church tower as the fight begins: he has seen him in the water. */
export function lakeLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (!inLakeTale(w) || !nearLake(w, seats)) return undefined;
  const other = knollLine(w) ?? quarrelLine(w); if (other) return other;
  const n = landlordNow(w)!, tower = marker(w, 'reidar-0');
  if (!tower || n.round || n.does === LORD.quiet || n.share < 1 || n.does > LORD.wave) return undefined;
  const t = (w.clock[0] - w.lake!.began[0]) / 60;
  return t < LAKESIDE.calls ? { key: `reidar-${w.lake!.began[0]}`, who: 'From the church tower', text: "He's in the lake! Get to the arm and point it at him!", body: -1, at: [tower.x, tower.y] } : undefined;
}

/** All three arms are back: the lake draws back, from the square outwards. */
function drains(w: World): void {
  const t = landlordNow(w)!.t, x = squareX(w), y = squareY(w);
  if (t < 3) return;
  if (t < 3.02) setArm(w, ARM.well, true, x, y, 0.25);
  layDisc(w, DRY.fallen, x, y, Math.min(LAKE.a * 2 + LAKE.square.x, LAKE.square.r + (t - 3) * LAKESIDE.drains)); openTo(w, DRY.fallen, 1);
  if (t > 12 && !bySquare(w, LAKESIDE.unseen)) clearLandlord(w);
}

function tick(w: World): void {
  const n = landlordNow(w)!, L = LAKESIDE, b = w.bodies;
  if (n.does === LORD.beaten) { tickLandlord(w); drains(w); tickKnoll(w); tickLake(w, roadLong(w)); tickPike(w); return; }
  let any = false;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - lakeX(w, 0), b.y[s] - lakeY(w, 0)) < L.water) any = true;
  if (!any) { if (!landlordRested(w)) landlordRests(w); return; }
  const yard = STOPS.findIndex((s) => s.id === 'lakeyard');
  leftAlone(w, w.trip!.stops[yard * STOP_SLOTS] === STOP_PHASE.won);
  if (landlordRested(w)) { if (bySquare(w, n.round ? L.comes : L.near)) setLandlord(w, n.round, false); }
  else if (!bySquare(w, n.does === LORD.quiet ? L.near + 6 : L.fights)) landlordRests(w);
  if (!landlordRested(w)) {
    if (!bySquare(w, L.begins)) holdLandlord(w);
    tickLandlord(w);
    if (n.does === LORD.quiet && landlordNow(w)!.does !== LORD.quiet) w.lake!.began[0] = w.clock[0];
  }
  tickKnoll(w); tickLake(w, roadLong(w)); tickPike(w);
}

/** A road that may have the lake on it. */
export function withLake(road: Mode): Mode {
  const m = withDen(withKnoll(withPike(withTenants(road))));
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-lake') && !!markerOf(w.def, 'lake-0');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) { w.lake = newLake(w); w.landlord = newLandlord(); landlordRests(w); } },
    director: (w) => { m.director(w); if (w.lake) { tick(w); tickDen(w); } },
    late: (w) => { m.late?.(w); if (w.lake) holdAtWater(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.lake ? [w.lake] : []), ...(w.landlord ? [w.landlord] : [])],
    unhurt: (w, i) => landlordSafe(w, i) || (m.unhurt?.(w, i) ?? false),
    noFreeze: (w, i) => isLandlord(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => isLandlord(w, i) || (m.spares?.(w, i) ?? false),
    enemies: { ...m.enemies, target: (w, i) => { const t = tenantTarget(w, i); return t >= 0 ? t : m.enemies?.target?.(w, i) ?? -1; } },
  };
}
