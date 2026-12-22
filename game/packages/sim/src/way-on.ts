/**
 * Where next, once the infirmary's well is free: the road up to the battery opens. The nurse says why (lines.ts moreUp), its lamps come on
 * one after another away from the well (client view3d/road-out.ts), the first two in view of it, and if nobody has set off up it
 * a while after things are quiet, each wizard is shown the way on the ground.
 * It opens as the first of the hurt who came is mended, or WAY_ON.wait s after the well is free; never over the one who is going, for
 * WAY_ON.latest s at most; and at once for whoever is already on the road.
 * why: code/2026-12-22-the-road-opens-with-the-nurses-word
 */
import { T } from './config';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { CARE, PT, ROAD_LEN, isSinking, roadAt } from './patients';
import { OLD, PATIENTS } from './patients-roster';
import { MAX_SEATS, alive, type World } from './world';

export const WAY_ON = {
  /** s after the well is free that the road opens if nobody has been mended yet, and at the latest, whoever is sinking. */
  wait: 20, latest: 60,
  /** s with the road open, nobody on it, and nobody coming in, sinking or being healed, before the arrow shows. */
  hint: 10,
  /** u along the road from the well: past this somebody is on their way. u from its middle that counts as on it. */
  gone: 28, wide: 9,
  /** u ahead of a wizard along the road that the arrow points to, and how near the well they must be to be shown it. */
  ahead: 9, near: 45,
} as const;
/** w.inf.state[IS.road] counts no further. */
const OPEN_MAX = T(60);

/** Has the road up been opened? */
export const roadOpen = (w: World): boolean => !!w.inf && w.inf.state[IS.road] > 0;
/** s since it was, up to a minute; -1 while it is shut. */
export const roadOpenFor = (w: World): number => (roadOpen(w) ? (w.inf!.state[IS.road] - 1) / T(1) : -1);

/** How far along the road wizard i is, u from its start by the well, and how far off its middle. */
function along(w: World, i: number): [number, number] {
  const well = infirmaryWell(w.def)!, x = w.bodies.x[i] - well.x, y = w.bodies.y[i] - well.y;
  let best = Infinity, at = 0;
  for (let d = 0; d <= ROAD_LEN; d++) {
    const [rx, ry] = roadAt(d), l = len(rx - x, ry - y);
    if (l < best) { best = l; at = d; }
  }
  return [at, best];
}
/** Is a wizard on their way up it? */
function onTheirWay(w: World): boolean {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || !alive(w, i)) continue;
    const [d, off] = along(w, i);
    if (d > WAY_ON.gone && off < WAY_ON.wide) return true;
  }
  return false;
}

/** Each tick, once the patients have moved (infirmary.ts lateInfirmary). */
export function tickWayOn(w: World): void {
  const st = w.inf!.state;
  if (!wellFree(w) || !infirmaryWell(w.def)) return;
  if (st[IS.road]) {
    if (st[IS.road] < OPEN_MAX) st[IS.road]++;
    // once somebody has set off there is nothing more to show
    if (st[IS.stay] >= 0 && st[IS.stay] < T(WAY_ON.hint) && w.inf!.care[CARE.calm] > 0 && !w.inf!.heldT.some((t) => t > 0)) st[IS.stay]++;
    if (st[IS.stay] >= 0 && onTheirWay(w)) st[IS.stay] = -1;
    return;
  }
  const going = PATIENTS.some((_, k) => isSinking(w, k)), mended = PATIENTS.some((_, k) => k > OLD && w.inf!.phase[k] === PT.safe);
  if (((mended || st[IS.free] >= T(WAY_ON.wait)) && !going) || st[IS.free] >= T(WAY_ON.latest) || onTheirWay(w)) st[IS.road] = 1;
}

/** Where wizard i is pointed to set off up the road, or undefined: it is shut, somebody has gone, or it isn't time yet. */
export function wayOnHint(w: World, i: number): [number, number] | undefined {
  const well = w.inf && infirmaryWell(w.def);
  if (!well || !roadOpen(w) || w.inf!.state[IS.stay] < T(WAY_ON.hint) || !w.seats.active[i] || !alive(w, i)) return undefined;
  if (len(w.bodies.x[i] - well.x, w.bodies.y[i] - well.y) > WAY_ON.near) return undefined;
  const [d, off] = along(w, i), [x, y] = roadAt(off > WAY_ON.wide ? d : d + WAY_ON.ahead);
  return [well.x + x, well.y + y];
}
