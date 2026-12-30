/**
 * The one night a year the lamps' story ends with (lamps.ts): the lamps of the town are out, and the white stag walks through its street
 * with the other animals behind it, past whoever stands there. Everybody it passes throws a shadow again, and each lamp comes alight
 * behind the last animal. It begins once the stag has its antlers and somebody comes to the town after dark, whoever is still at the old stones (where the herd is gone from then on), from the far end of the
 * street, and hurts nobody. By day nobody sees it: then it has been. Its state lies with the stag's (stag.ts).
 * why: design/2026-12-29-the-lamps
 */
import { T } from './config';
import { isDark } from './day';
import { marker, nearest, taleEnded } from './folk';
import { len } from './geom';
import { MOMENTS } from './moment';
import { DEER_DOES, STAG, STAG_PHASE, STAG_WALK, animalGoes, animalSet, herdLooks, stagGone, stagPhase, stagT, walkState } from './stag';
import { STOPS } from './trip-stops';
import { MAX_SEATS, type World } from './world';

export const HERD_WALK = {
  /** u from the town's middle that somebody has to be for it to begin; u before that middle, along the street, that the stag comes from, and u past it that it walks at the most; u a second. */
  comes: 24, from: 42, on: 130, pace: 1.9,
  /** u behind the stag that the first of the others walk, from one pair to the next, how much further back one of a pair is, u they are off the middle of the street, and u that each of them strays from that. */
  behind: 4.9, rows: 3.7, back: 1.5, aside: 1.2, strays: 0.35,
  /** u they keep from a wizard in their way, u before one that they begin to, and × their pace that they step aside at. */
  berth: 2.4, sees: 5, steps: 1.8,
  /** u past the middle that the last of them is when people find their words again; u from every wizard at which they are gone. */
  words: 3, unseen: 40,
  /** s after the stag is whole that all of them turn their heads to the town. */
  looks: 2.5,
} as const;
const TOWN = STOPS.find((s) => s.id === 'town')!.at;

interface Spot { readonly x: number; readonly y: number }
/** The street: the points of the road through the town, and how far along it each lies from the town's middle. Found once for the land last asked about. */
let found: { def: World['def']; at: readonly (Spot & { u: number })[] } | null = null;
function street(w: World): readonly (Spot & { u: number })[] {
  if (found?.def === w.def) return found.at;
  const m = marker(w, TOWN), roads: Spot[][] = [];
  for (let r = 0; m && marker(w, `road-${r}-0`); r++) { const all: Spot[] = []; for (let n = 0, q = marker(w, `road-${r}-0`); q; q = marker(w, `road-${r}-${++n}`)) all.push(q); roads.push(all); }
  let best: Spot[] = [], mid = 0, d = Infinity;
  for (const all of roads) all.forEach((q, n) => { const e = len(q.x - m!.x, q.y - m!.y); if (e < d) { d = e; best = all; mid = n; } });
  const at = best.map((q) => ({ x: q.x, y: q.y, u: 0 }));
  for (let n = mid + 1; n < at.length; n++) at[n].u = at[n - 1].u + len(at[n].x - at[n - 1].x, at[n].y - at[n - 1].y);
  for (let n = mid - 1; n >= 0; n--) at[n].u = at[n + 1].u - len(at[n].x - at[n + 1].x, at[n].y - at[n + 1].y);
  found = { def: w.def, at };
  return at;
}
/** The point u along the street, `aside` u to the right of whoever walks it `way` (1 or -1); past its ends straight on. */
function along(w: World, u: number, aside: number, way: number): Spot {
  const all = street(w);
  let n = 0; while (n < all.length - 2 && all[n + 1].u < u) n++;
  const p = all[n], q = all[n + 1], l = q.u - p.u || 1, ux = (q.x - p.x) / l, uy = (q.y - p.y) / l;
  return { x: p.x + ux * (u - p.u) - uy * aside * way, y: p.y + uy * (u - p.u) + ux * aside * way };
}
/** How far along the street a point lies. */
function beside(w: World, x: number, y: number): number {
  const all = street(w);
  let u = 0, d = Infinity;
  for (let n = 0; n < all.length - 1; n++) {
    const p = all[n], q = all[n + 1], l = q.u - p.u || 1, k = Math.max(0, Math.min(1, ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / (l * l))), e = len(p.x + (q.x - p.x) * k - x, p.y + (q.y - p.y) * k - y);
    if (e < d) { d = e; u = p.u + k * l; }
  }
  return u;
}
const stray = (k: number): number => HERD_WALK.strays * (((k * 5) % 7) / 3 - 1);
/** u behind the stag that animal k walks. */
const lag = (k: number): number => (k ? HERD_WALK.behind + ((k - 1) >> 1) * HERD_WALK.rows + (k & 1 ? 0 : HERD_WALK.back) + stray(k) : 0);
const TAIL = lag(STAG.herd - 1);

/** Is it still to come, for a party that comes there now? */
export const walkDue = (w: World): boolean => !!w.stag && walkState(w)[0] === STAG_WALK.ahead && stagPhase(w) === STAG_PHASE.over && taleEnded(w) && isDark(w) && street(w).length > 1;
/** Whole again and still at the stones, do they look to the town by now, where they are to walk tonight? */
export const looksHome = (w: World): boolean => walkDue(w) && !stagGone(w) && stagT(w) > T(MOMENTS.whole.s + HERD_WALK.looks);
/** Do they walk now? */
export const walking = (w: World): boolean => !!w.stag && (walkState(w)[0] === STAG_WALK.there || walkState(w)[0] === STAG_WALK.back);
const way = (w: World): number => (walkState(w)[0] === STAG_WALK.back ? -1 : 1);
/** Has the one `back` u behind the stag come past a point beside the street yet? */
const past = (w: World, x: number, y: number, back: number): boolean => walkState(w)[1] - HERD_WALK.from - back > beside(w, x, y) * way(w);
/** Has nobody in the town a shadow yet, or not whoever stands here? */
export const walkShadowless = (w: World, x: number, y: number): boolean => walkDue(w) || (walking(w) && !past(w, x, y, 0));
/** Does lamp-light still wait for them at a point? */
export const walkDark = (w: World, x: number, y: number): boolean => walkDue(w) || (walking(w) && !past(w, x, y, TAIL + 1));
/** While they come and pass, nobody in the town says a word. */
export const walkHush = (w: World): boolean => walkDue(w) || (walking(w) && walkState(w)[1] - HERD_WALK.from - TAIL < HERD_WALK.words);

/** Where animal k belongs now: its place in the street, and round a wizard who stands there. */
function place(w: World, k: number): Spot {
  const to = way(w), u = walkState(w)[1] - HERD_WALK.from - lag(k), off = k ? (k & 1 ? 1 : -1) * HERD_WALK.aside + stray(k + 2) : 0, b = w.bodies, q = along(w, u * to, off, to), on = along(w, (u + 1) * to, off, to), ux = on.x - q.x, uy = on.y - q.y;
  let push = 0;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    const dx = b.x[s] - q.x, dy = b.y[s] - q.y, ahead = dx * ux + dy * uy, side = -dx * uy + dy * ux, near = 1 - Math.abs(ahead) / HERD_WALK.sees;
    if (near > 0 && Math.abs(side) < HERD_WALK.berth) { const by = (side > 0 || (side === 0 && off <= 0) ? side - HERD_WALK.berth : side + HERD_WALK.berth) * Math.min(1, near * 2); if (Math.abs(by) > Math.abs(push)) push = by; }
  }
  return { x: q.x - uy * push, y: q.y + ux * push };
}

/** A tick of it, in the lamps' town. True: it is over with this tick. */
export function tickWalk(w: World): boolean {
  const m = marker(w, TOWN)!;
  if (!walking(w)) {
    if (looksHome(w)) herdLooks(w, m.x, m.y);
    if (walkState(w)[0] !== STAG_WALK.ahead || stagPhase(w) !== STAG_PHASE.over || nearest(w, m.x, m.y)[1] > HERD_WALK.comes) return false;
    if (!walkDue(w)) { walkState(w, STAG_WALK.been, 0); return true; }
    // from the end of the street that they are further from
    const [one, two] = [-1, 1].map((e) => { const q = along(w, e * HERD_WALK.from, 0, 1); return nearest(w, q.x, q.y)[1]; });
    walkState(w, one >= two ? STAG_WALK.there : STAG_WALK.back, 0);
    for (let k = 0; k < STAG.herd; k++) { const q = place(w, k), on = along(w, (1 - HERD_WALK.from - lag(k)) * way(w), 0, 1), at = along(w, -(HERD_WALK.from + lag(k)) * way(w), 0, 1); animalSet(w, k, q.x, q.y, on.x - at.x, on.y - at.y, DEER_DOES.runs); }
    return false;
  }
  const gone = walkState(w)[1] + HERD_WALK.pace / 60;
  walkState(w, walkState(w)[0], gone);
  let near = Infinity;
  for (let k = 0; k < STAG.herd; k++) { const q = place(w, k); animalGoes(w, k, q.x, q.y, HERD_WALK.pace * HERD_WALK.steps); near = Math.min(near, nearest(w, q.x, q.y)[1]); }
  if (gone - HERD_WALK.from - TAIL < HERD_WALK.on && (near < HERD_WALK.unseen || nearest(w, m.x, m.y)[1] < HERD_WALK.unseen && gone < HERD_WALK.from + TAIL)) return false;
  walkState(w, STAG_WALK.been, 0);
  return true;
}
