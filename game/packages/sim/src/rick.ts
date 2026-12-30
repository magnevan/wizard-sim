/**
 * The hay Pots burns where people haven't paid (land-tales.ts `chief`). As the party comes into view he throws a pot at a rick by the road,
 * and the fire creeps through the stubble towards the barn behind it. It is fire on the ground like any other: Water puts it out
 * wherever it reaches, and it goes on from what is left. It creeps only while he lives, and once the barn has burnt for a while it is lost.
 *
 * All of it is w.trip.rick, one set of slots. why: design/2026-12-29-pots-and-the-hay
 */
import { T } from './config';
import { EL } from './elements';
import { marker, nearest, type FolkLine } from './folk';
import { len } from './geom';
import { throwPot } from './jobs';
import { packGive } from './pack';
import type { Deeds } from './deeds';
import { feedFire, floorDisc, surfAt } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { MAX_SEATS, SURF, type World } from './world';

export const RICK = {
  /** u from a wizard at which he throws, and s from his swing to the pot in the air. */
  sees: 17, swings: 0.7,
  /** The fire round the rick, u from its middle, at so many places; and u across each place that burns. */
  round: 2.1, places: 10, spot: 0.6,
  /** u between the places on the way to the barn, and s for each while he lives. */
  apart: 0.8, creeps: 4.5,
  /** s the barn burns before it is lost, and until the hay is burnt down. */
  holds: 40, burns: 50,
  /** Every so many s the fire is fed. */
  feed: 0.5,
  /** u from every wizard at which a fire nobody fights is forgotten. */
  gone: 70,
  coins: 10, loaves: 1,
  says: 4, heard: 26,
} as const;
/** Whole; he throws; it burns; put out in time; the barn is lost. */
export const RICK_PHASE = { whole: 0, thrown: 1, burns: 2, saved: 3, lost: 4 } as const;
const P = RICK_PHASE;
/** Slots of w.trip.rick: `t` ticks in this phase; `burnt` ticks the hay has burnt; `front` how many places of the way burn; `creep` ticks since the last; `barn` ticks the barn has burnt; `said` the line, + 1, `sayT` its ticks; `lands` the tick of this phase at which his pot comes down, 0 before it has left his hand. */
const S = { phase: 0, t: 1, burnt: 2, front: 3, creep: 4, barn: 5, said: 6, sayT: 7, lands: 8 } as const;
export const RICK_SLOTS = 9;

/** What it needs of the road: Pots's body or -1, and whether his stop is won. */
export interface RickRoad { readonly pots: (w: World) => number; readonly won: (w: World) => boolean }

export const rickPhase = (w: World): number => w.trip?.rick[S.phase] ?? P.whole;
/** 0 to 1, how far the hay has burnt down. */
export const rickBurnt = (w: World): number => Math.min(1, (w.trip?.rick[S.burnt] ?? 0) / T(RICK.burns));
/** Does the hay itself still burn? */
export const rickAlight = (w: World): boolean => { const m = marker(w, 'rick'); return !!m && rickPhase(w) === P.burns && rickBurnt(w) < 1 && round(m).some(([x, y]) => lit(w, x, y)); };
/** Does the barn's wall burn? */
export const barnAlight = (w: World): boolean => rickPhase(w) === P.burns && w.trip!.rick[S.barn] > 0;
/** The way he faces as he throws at it, turns, or undefined for anybody who doesn't. */
export function rickThrows(w: World, i: number, road: RickRoad): number | undefined {
  if (rickPhase(w) !== P.thrown || road.pots(w) !== i) return undefined;
  const m = marker(w, 'rick')!;
  return atan2Turns(m.y - w.bodies.y[i], m.x - w.bodies.x[i]);
}

interface Spot { readonly x: number; readonly y: number }
const round = (m: Spot): [number, number][] => Array.from({ length: RICK.places }, (_, n) => [m.x + cosTurns(n / RICK.places) * RICK.round, m.y + sinTurns(n / RICK.places) * RICK.round]);
/** The places between the hay and the barn's wall, the first by the hay. */
function way(w: World): [number, number][] {
  const m = marker(w, 'rick')!, to = marker(w, 'rick-barn')!, d = len(to.x - m.x, to.y - m.y) || 1, n = Math.max(1, Math.round((d - RICK.round) / RICK.apart));
  return Array.from({ length: n }, (_, k) => { const f = (RICK.round + ((k + 1) * (d - RICK.round)) / n) / d; return [m.x + (to.x - m.x) * f, m.y + (to.y - m.y) * f]; });
}
const lit = (w: World, x: number, y: number): boolean => surfAt(w, x, y) === SURF.fire;
const light = (w: World, x: number, y: number): void => floorDisc(w, x, y, RICK.spot, EL.fire);
const says = (w: World, line: number): void => { const r = w.trip!.rick; r[S.said] = line + 1; r[S.sayT] = 0; };
const go = (w: World, phase: number): void => { w.trip!.rick[S.phase] = phase; w.trip!.rick[S.t] = 0; };

/** As if he had never thrown; with him beaten, whatever burns goes on dying down. */
export function rickAgain(w: World, road: RickRoad): void { const p = rickPhase(w); if ((p === P.thrown || p === P.burns) && road.pots(w) >= 0) w.trip!.rick.fill(0); }
/** It is out, and the barn stands. */
function saved(w: World, line: number): void { go(w, P.saved); says(w, line); packGive(w, 'coin', RICK.coins); packGive(w, 'provisions', RICK.loaves); }

/** Once a tick, after the road's stops. */
export function tickRick(w: World, road: RickRoad): void {
  const m = marker(w, 'rick');
  if (!m) return;
  const r = w.trip!.rick, b = w.bodies, p = r[S.phase];
  if (r[S.said] && ++r[S.sayT] > T(RICK.says)) r[S.said] = 0;
  if (p === P.saved || p === P.lost) return;
  r[S.t]++;
  if (p === P.whole) {
    const i = road.pots(w);
    if (i >= 0 && nearest(w, b.x[i], b.y[i])[1] < RICK.sees) { go(w, P.thrown); says(w, LINE.throws); }
    return;
  }
  if (p === P.thrown) {
    const i = road.pots(w);
    // (beaten before it left his hand: that saves the hay as well)
    if (i < 0 && !r[S.lands]) { saved(w, LINE.done); return; }
    if (i >= 0 && r[S.t] === T(RICK.swings)) { b.lockX[i] = m.x; b.lockY[i] = m.y; throwPot(w, i); r[S.lands] = r[S.t] + T(len(m.x - b.x[i], m.y - b.y[i]) / 9); }
    if (!r[S.lands] || r[S.t] < r[S.lands]) return;
    for (const [x, y] of round(m)) light(w, x, y);
    go(w, P.burns);
    return;
  }
  // (with him beaten it goes on without them, one way or the other)
  if (nearest(w, m.x, m.y)[1] > RICK.gone && road.pots(w) >= 0) { r.fill(0); return; }
  if (r[S.barn] && ++r[S.barn] > T(RICK.holds)) { go(w, P.lost); says(w, LINE.lost); return; }
  if (r[S.burnt] < T(RICK.burns)) r[S.burnt]++;
  if (w.clock[0] % T(RICK.feed)) return;
  // what of it burns still is kept burning while he lives, or once the barn has caught; else it dies down by itself
  const steps = way(w), near = round(m).filter(([x, y]) => lit(w, x, y)), far = steps.map(([x, y], n) => (n < r[S.front] && lit(w, x, y) ? n : -1)).filter((n) => n >= 0), pots = road.pots(w) >= 0;
  if (!near.length && !far.length) {
    saved(w, pots ? LINE.out : LINE.done);
    return;
  }
  if (pots || r[S.barn]) { if (r[S.burnt] < T(RICK.burns)) for (const [x, y] of near) feedFire(w, x, y, RICK.spot); for (const n of far) feedFire(w, ...steps[n], RICK.spot); }
  // (put out in the middle of it, it goes on from what burns nearest the barn)
  r[S.front] = far.length ? far[far.length - 1] + 1 : 0;
  if (!pots || (r[S.creep] += T(RICK.feed)) < T(RICK.creeps)) return;
  r[S.creep] = 0;
  if (r[S.front] < steps.length) light(w, ...steps[r[S.front]++]);
  else if (!r[S.barn]) { r[S.barn] = 1; says(w, LINE.catches); }
}

/** (one that burnt as they left it is whole again: he is beaten, and nobody throws at it) */
export const RICK_DEEDS: Deeds = {
  id: 'hay',
  keep: (w) => { const r = w.trip!.rick, p = r[S.phase]; return { saved: +(p === P.saved), lost: +(p === P.lost), burnt: p === P.saved || p === P.lost ? r[S.burnt] : 0 }; },
  bring: (w, had) => { const r = w.trip!.rick; if (!had('saved') && !had('lost')) return; r[S.phase] = had('saved') ? P.saved : P.lost; r[S.burnt] = Math.min(T(RICK.burns), had('burnt')); },
};

const LINE = { throws: 0, catches: 1, out: 2, done: 3, lost: 4 } as const;
/** What Pots says of it; `done` and `lost` are for when he may be gone, and then nobody says them. */
const LINES = ["First one's free!", 'Ooh. The barn as well. Bonus!', "Oi! I'd only just got that going!", '', 'And THAT is why you pay on Fridays.'] as const;
export function rickLine(w: World, seats: readonly number[], road: RickRoad): FolkLine | undefined {
  const n = (w.trip?.rick[S.said] ?? 0) - 1, i = n >= 0 && LINES[n] ? road.pots(w) : -1, b = w.bodies;
  if (i < MAX_SEATS || !seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < RICK.heard)) return undefined;
  return { key: `rick/${n}`, who: 'Pots', text: LINES[n], body: i, at: [b.x[i], b.y[i]] };
}
