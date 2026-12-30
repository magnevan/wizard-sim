/**
 * The old den in the reeds, on the lake's land (lakeside.ts): the arms kept it dry for forty years, until the Landlord took them. Those who lived there
 * are still in it, afloat on their beds. A bed drifts about its place, and whoever is on it is dry and shoots from there. A hard enough shove puts
 * them in the water with everybody else; ice round a bed holds it where it is and is a way over to it.
 * w.lake.beds has who has been put off theirs.
 * why: design/2026-12-30-a-den-afloat-on-its-beds
 */
import { len } from './geom';
import type { Mode } from './mode';
import { markerOf } from './room';
import { cellAt } from './surfaces';
import { sinTurns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { KIND, MAX_SEATS, SURF, alive, type World } from './world';

export const DEN = {
  /** How many beds there are: whoever stands at the stop's first so many markers has one. */
  beds: 3,
  /** u that a bed drifts to either side of its place, and s it takes to be back. */
  drifts: 0.9, round: 11,
  /** u/s of a shove that puts somebody off their bed. */
  shove: 7,
  /** u over the water that a bed's mattress lies. */
  high: 0.75,
} as const;
const STOP = STOPS.findIndex((s) => s.id === 'oldden');
export interface BedNow { readonly x: number; readonly y: number; /** How it is turned, turns. */ readonly a: number; /** Nobody has it any more. */ readonly left: boolean }
/** Bed k as it lies now, or null where there is no den. */
export function bedNow(w: World, k: number): BedNow | null {
  const m = w.lake ? markerOf(w.def, `oldden-${k}`) : undefined;
  if (!m) return null;
  // (held by ice: it is still while any lies at its place)
  const c = cellAt(w, m.x, m.y), held = c >= 0 && w.surf.kind[c] === SURF.floe, t = held ? 0 : w.clock[0] / 60 / DEN.round + k * 0.37;
  return { x: m.x + sinTurns(t) * DEN.drifts, y: m.y + sinTurns(t * 1.6 + 0.2) * DEN.drifts * 0.6, a: 0.25 + 0.09 * sinTurns(t * 0.8 + k * 0.3) + (k - 1) * 0.06, left: !!w.lake!.beds[k] };
}
/** The bed that body i is on, or -1. */
export function bedOf(w: World, i: number): number {
  if (!w.lake || w.trip?.stop[i] !== STOP + 1 || w.bodies.kind[i] !== KIND.enemy) return -1;
  const n = w.trip.place[i];
  return n < DEN.beds && !w.lake.beds[n] ? n : -1;
}

export function tickDen(w: World): void {
  const b = w.bodies, phase = w.trip!.stops[STOP * STOP_SLOTS];
  if (phase < STOP_PHASE.fight) w.lake!.beds.fill(0);
  if (phase === STOP_PHASE.ahead || phase === STOP_PHASE.won) return;
  let on = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    const k = bedOf(w, i);
    if (k < 0) continue;
    on |= 1 << k;
    if (!alive(w, i)) { w.lake!.beds[k] = 1; continue; }
    if (len(b.kx[i], b.ky[i]) > DEN.shove) { w.lake!.beds[k] = 1; continue; }
    const d = bedNow(w, k)!;
    b.x[i] = d.x; b.y[i] = d.y; b.vx[i] = b.vy[i] = 0;
  }
  // (whose body is gone already has left it too)
  if (phase === STOP_PHASE.fight) for (let k = 0; k < DEN.beds; k++) if (!(on & (1 << k))) w.lake!.beds[k] = 1;
}

/** A lake's mode with the old den in it. */
export const withDen = (m: Mode): Mode => ({
  ...m,
  aboard: (w, i) => bedOf(w, i) >= 0 || (m.aboard?.(w, i) ?? false),
  enemies: { ...m.enemies, standoff: (w, i, t) => { const k = bedOf(w, i), d = k >= 0 ? bedNow(w, k) : null; return d ? [d.x, d.y] : m.enemies?.standoff?.(w, i, t); } },
});
