/**
 * Where next, once the infirmary's well is free: the road up to the battery opens. One of the hurt by the
 * well says why (lines.ts moreUp), its lamps come on
 * one after another away from the well (client view3d/road-out.ts), the first two in view of it, and if nobody has set off up it
 * a while after things are quiet, each wizard is shown the way on the ground.
 * It opens as the first of the hurt who came is mended, or WAY_ON.wait s after they set out; never over one who is going
 * before a wizard's eyes, for WAY_ON.latest s at most; and at once for whoever is already on the road.
 * why: code/2026-12-22-the-road-opens-with-a-word
 */
import { T } from './config';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { CARE, PT, WAY_IN, goingNow, nearestOnRoad, roadAt } from './patients';
import { OLD, PATIENTS } from './patients-roster';
import { atan2Turns } from './trig';
import { workAdd } from './work';
import { MAX_SEATS, alive, type World } from './world';

export const WAY_ON = {
  /** s after the hurt from the road set out that it opens if none of them has been mended yet, and at the latest, whoever is sinking. */
  wait: 45, latest: 75,
  /** s whoever says it looks up the road. */
  look: 8,
  /** s with the road open, nobody on it, and nobody coming in, sinking or being healed, before the arrow shows. */
  hint: 10,
  /** u along the road from the well: past this somebody is on their way. u from its middle that counts as on it. */
  gone: 28, wide: 9,
  /** u ahead of a wizard along the road that the arrow points to, and how near the well they must be to be shown it. */
  ahead: 9, near: 45,
} as const;
/** Who may say where next, first choice first: the bunch who always come, then the archer. */
const GUIDES = ['joss', 'wick', 'hanne', 'archer'].map((id) => PATIENTS.findIndex((p) => p.id === id));
/** w.inf.state[IS.road] counts no further. */
const OPEN_MAX = T(60);

/** Has the road up been opened? */
export const roadOpen = (w: World): boolean => !!w.inf && w.inf.state[IS.road] > 0;
/** s since it was, up to a minute; -1 while it is shut. */
export const roadOpenFor = (w: World): number => (roadOpen(w) ? (w.inf!.state[IS.road] - 1) / T(1) : -1);

/** How far along the road wizard i is, u from its start by the well, and how far off its middle. */
function along(w: World, i: number): readonly [number, number] {
  const well = infirmaryWell(w.def)!;
  return nearestOnRoad(w.bodies.x[i] - well.x, w.bodies.y[i] - well.y);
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

/** Has anyone been mended since the well came free, or is there nobody left to mend? (Whoever a save brings back mended has stood there longer.) */
function eased(w: World): boolean {
  const inf = w.inf!;
  if (!inf.care[CARE.came]) return false;
  let left = false;
  for (let k = OLD + 1; k < PATIENTS.length; k++) {
    const ph = inf.phase[k];
    if (ph === PT.safe && inf.phaseT[k] < inf.care[CARE.since]) return true;
    left ||= ph !== PT.away && ph !== PT.safe && ph !== PT.cot;
  }
  return !left;
}
/** Who says it: one of the bunch where they sat down, on the road's side of the well; else someone mended there; else the old soldier. */
function pickGuide(w: World): number {
  const inf = w.inf!;
  for (const k of GUIDES) if (inf.slot[k] >= 0 && (inf.phase[k] === PT.safe || (inf.phase[k] === PT.down && !PATIENTS[k].sinking))) return k;
  return OLD;
}
/** The body of whoever says where next, or -1. */
export const guideBody = (w: World): number => (w.inf && w.inf.state[IS.guide] ? w.inf.slot[w.inf.state[IS.guide] - 1] : -1);

/** Each tick, once the patients have moved (infirmary.ts lateInfirmary). */
export function tickWayOn(w: World): void {
  const st = w.inf!.state, well = infirmaryWell(w.def);
  if (!wellFree(w) || !well) return;
  workAdd('way on', WAY_IN.length);
  if (st[IS.road]) {
    if (st[IS.road] < OPEN_MAX) st[IS.road]++;
    const i = guideBody(w);
    if (i >= 0 && st[IS.road] < T(WAY_ON.look)) { // they look up the road as they say it
      const [x, y] = roadAt(WAY_ON.gone);
      w.bodies.face[i] = atan2Turns(well.y + y - w.bodies.y[i], well.x + x - w.bodies.x[i]);
    }
    // once somebody has set off there is nothing more to show
    if (st[IS.stay] >= 0 && st[IS.stay] < T(WAY_ON.hint) && w.inf!.care[CARE.calm] > 0 && !w.inf!.heldT.some((t) => t > 0)) st[IS.stay]++;
    if (st[IS.stay] >= 0 && onTheirWay(w)) st[IS.stay] = -1;
    return;
  }
  const since = w.inf!.care[CARE.since], going = PATIENTS.some((_, k) => goingNow(w, k));
  if (((eased(w) || since >= T(WAY_ON.wait)) && !going) || since >= T(WAY_ON.latest) || onTheirWay(w)) { st[IS.road] = 1; st[IS.guide] = pickGuide(w) + 1; }
}

/** Where wizard i is pointed to set off up the road, or undefined: it is shut, somebody has gone, or it isn't time yet. */
export function wayOnHint(w: World, i: number): [number, number] | undefined {
  const well = w.inf && infirmaryWell(w.def);
  if (!well || !roadOpen(w) || w.inf!.state[IS.stay] < T(WAY_ON.hint) || !w.seats.active[i] || !alive(w, i)) return undefined;
  if (len(w.bodies.x[i] - well.x, w.bodies.y[i] - well.y) > WAY_ON.near) return undefined;
  const [d, off] = along(w, i), [x, y] = roadAt(off > WAY_ON.wide ? d : d + WAY_ON.ahead);
  return [well.x + x, well.y + y];
}
