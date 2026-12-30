/**
 * "The lake" on its land (land-tales.ts `lake`): the lake that brass arms hold open (lake.ts), with the Landlord in it (landlord.ts), as one stop
 * among a land's others. He is there while somebody is near, begins once they are in his square, and lets off when all of them have gone: the round
 * starts over then, and his wounds stay. Whoever sends him more tenants does it from the yard on the shore, so with that beaten fewer come.
 * Once he is beaten the arms are back, and the lake draws back from the square until all of it is dry.
 * why: code/2026-12-29-a-fight-room-on-a-land
 */
import { T } from './config';
import type { Deeds } from './deeds';
import { ARCH } from './archetypes';
import { marker, type FolkLine } from './folk';
import { len } from './geom';
import { ARM, BEGAN, DRY, LAKE, calmLake, holdAtWater, lakeX, lakeY, layDisc, newLake, openTo, setArm, squareX, squareY, tickLake } from './lake';
import { LANDLORD, LORD, clearLandlord, holdLandlord, isLandlord, landlordHad, landlordKept, landlordNow, landlordRested, landlordRests, landlordSafe, leftAlone, newLandlord, setLandlord, tenantTarget, tickLandlord, type LandlordNow } from './landlord';
import { tickDen, withDen } from './den';
import { KNOLL_DOES, knollLine, knollNow, roadLong, tickKnoll, withKnoll } from './knoll';
import type { Mode } from './mode';
import { markerOf } from './room';
import { tickPike, withPike } from './pike';
import { quarrelLine, withTenants } from './tenants';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';

export const LAKESIDE = {
  /** u from the square's middle: that somebody has to be for him to be there; that they are in his square; that a round he has begun goes on; and that a later round begins. */
  near: 74, begins: 14, fights: 54, comes: 32,
  /** u from the lake's middle beyond which nobody has to do with its water. */
  water: 130,
  /** u/s that the lake draws back from the square, once he is beaten. */
  drains: 7,
  /** s from the fight's start that Reidar calls from the church tower. */
  calls: 5,
  /** s of his first word to whoever comes down on to the lake's floor. */
  word: 6,
  /** u from the square's middle within which his tenants run once he is beaten; s from when he sits down until he has had his say, and Reidar (one of them has it between, until LANDLORD.door), and u from the church's door within which nobody needs to be called up to it. */
  leaves: 60, over: { his: 2.6, up: 10, near: 14 },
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
  const n = landlordNow(w)!, tower = marker(w, 'reidar-0'), began = w.lake!.began, since = (k: number): number => (began[k] ? (w.clock[0] - began[k]) / 60 : Infinity);
  if (n.does === LORD.beaten) return overLine(w, n);
  const other = knollLine(w) ?? quarrelLine(w); if (other) return other;
  const calls = (key: string, text: string): FolkLine | undefined => tower && { key, who: 'From the church tower', text, body: -1, at: [tower.x, tower.y] };
  if (n.round === 1 && since(BEGAN.flood) < LAKESIDE.calls) return calls(`flood-${began[BEGAN.flood]}`, "The square's gone under! It's washed you up at the church!");
  if (n.does === LORD.quiet && since(BEGAN.word) < LAKESIDE.word) return calls('reidar-first', "You're no tenant! Reidar here, up the tower! It's our village, and he lets it to robbers!");
  if (!tower || n.round || n.does === LORD.quiet || n.share < 1 || n.does > LORD.wave) return undefined;
  return since(BEGAN.fight) < LAKESIDE.calls ? calls(`reidar-${began[BEGAN.fight]}`, "He's in the lake! Get to the arm and point it at him!") : undefined;
}
/** Once he is beaten: he has a word for it, one of his tenants has another, and Reidar calls the party up to the church. */
function overLine(w: World, n: LandlordNow): FolkLine | undefined {
  const { his, up, near } = LAKESIDE.over, b = w.bodies, t = n.t - LANDLORD.staggers;
  if (t < 0) return undefined;
  if (t < his) return isLandlord(w, n.body) ? { key: 'lord-over', who: 'The Landlord', text: 'But the water was included!', body: n.body, at: [b.x[n.body], b.y[n.body]] } : undefined;
  if (t < LANDLORD.door) { const i = w.lake!.began[BEGAN.says] - 1; return !(i >= 0 && b.kind[i] === KIND.enemy && alive(w, i) && b.grp[i] >= 0) ? undefined : { key: 'tenant-over', who: b.arch[i] === ARCH.highwayman ? 'The highwayman' : 'Goblin', text: 'He had my deposit!', body: i, at: [b.x[i], b.y[i]] }; }
  const at = marker(w, 'reidar-0');
  return at && t < up && !w.seats.active.some((on, s) => !!on && len(b.x[s] - at.x, b.y[s] - at.y) < near) ? { key: 'reidar-over', who: 'Reidar', text: "It's gone! The whole lake! Come up to the church!", body: -1, at: [at.x, at.y] } : undefined;
}
/** Is it over for those of his at stop k, whether they were met or not? The street and the knoll are; the yard on the shore too, unless somebody is fighting there. */
export function lakeLets(w: World, k: number): boolean {
  const id = k < STOPS.length ? STOPS[k].id : '';
  if (id !== 'lakestreet' && id !== 'lakeknoll' && id !== 'lakeyard') return false;
  const n = inLakeTale(w) ? landlordNow(w)! : undefined;
  return n?.does === LORD.beaten && n.t >= LANDLORD.staggers && (id !== 'lakeyard' || w.trip!.stops[k * STOP_SLOTS] !== STOP_PHASE.fight);
}
/** Who runs once he is beaten: his tenants by the square, and everybody at the stops that are his (lakeLets). */
export function lakeLeaves(w: World): number[] {
  const n = inLakeTale(w) ? landlordNow(w)! : undefined, b = w.bodies, out: number[] = [];
  if (n?.does !== LORD.beaten || n.t < LANDLORD.staggers) return out;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || !alive(w, i) || isLandlord(w, i) || b.arch[i] === ARCH.pike) continue;
    const k = w.trip!.stop[i] - 1;
    if (k >= 0 ? lakeLets(w, k) : b.grp[i] >= 0 || len(b.x[i] - squareX(w), b.y[i] - squareY(w)) < LAKESIDE.leaves) out.push(i);
  }
  return out;
}
/** One of those who run has a word for it: whoever is nearest to the party as the Landlord has had his. */
function tenantSays(w: World): void {
  const n = landlordNow(w)!, b = w.bodies;
  if (w.lake!.began[BEGAN.says] || n.t < LANDLORD.staggers + LAKESIDE.over.his) return;
  let who = 0, d = Infinity;
  for (const i of lakeLeaves(w)) { let e = Infinity; for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q]) e = Math.min(e, len(b.x[q] - b.x[i], b.y[q] - b.y[i])); if (e < d) { d = e; who = i + 1; } }
  w.lake!.began[BEGAN.says] = who;
}

/** All three arms are back: the lake draws back, from the square outwards. */
function drains(w: World): void {
  const t = landlordNow(w)!.t, x = squareX(w), y = squareY(w);
  if (t >= 3 && t < 3.02) setArm(w, ARM.well, true, x, y, 0.25);
  layDisc(w, DRY.fallen, x, y, Math.min(LAKE.a * 2 + LAKE.square.x, LAKE.square.r + t * LAKESIDE.drains)); openTo(w, DRY.fallen, 1);
  if (t > 12 && !bySquare(w, LAKESIDE.unseen)) clearLandlord(w);
}

function tick(w: World): void {
  const n = landlordNow(w)!, L = LAKESIDE, b = w.bodies;
  if (n.does === LORD.beaten) { tickLandlord(w); tenantSays(w); drains(w); tickKnoll(w); tickLake(w, roadLong(w)); tickPike(w); return; }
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
    if (n.does === LORD.quiet && landlordNow(w)!.does !== LORD.quiet) w.lake!.began[BEGAN.fight] = w.clock[0];
  }
  const down = (s: number): boolean => !!w.seats.active[s] && b.kind[s] === KIND.wizard && Math.abs(b.x[s] - lakeX(w, 0)) < LAKE.a - 6 && Math.abs(b.y[s] - lakeY(w, 0)) < LAKE.b;
  if (!w.lake!.began[BEGAN.word] && n.does === LORD.quiet && !knollLine(w) && !quarrelLine(w) && knollNow(w).does === KNOLL_DOES.dry && w.seats.active.some((_, s) => down(s))) w.lake!.began[BEGAN.word] = w.clock[0];
  tickKnoll(w); tickLake(w, roadLong(w)); tickPike(w);
}

const LAKE_DEEDS: Deeds = {
  id: 'lake',
  keep: (w) => ({ ...landlordKept(w), word: +(w.lake!.began[BEGAN.word] !== 0) }),
  bring: (w, had) => {
    landlordHad(w, had);
    if (had('word')) w.lake!.began[BEGAN.word] = -T(LAKESIDE.word);
    if (landlordNow(w)!.does !== LORD.beaten) return;
    // the lake has drawn back as far as it goes, and the arm is where it belongs
    calmLake(w, false); setArm(w, ARM.well, true, squareX(w), squareY(w), 0.25); drains(w); openTo(w, DRY.fallen, 1, true);
  },
};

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
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.lake ? [LAKE_DEEDS] : [])],
    unhurt: (w, i) => landlordSafe(w, i) || (m.unhurt?.(w, i) ?? false),
    noFreeze: (w, i) => isLandlord(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => isLandlord(w, i) || (m.spares?.(w, i) ?? false),
    enemies: { ...m.enemies, target: (w, i) => { const t = tenantTarget(w, i); return t >= 0 ? t : m.enemies?.target?.(w, i) ?? -1; } },
  };
}
