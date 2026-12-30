/**
 * The knoll by the dry road, on the lake's land (lakeside.ts): goblins camp at its foot, in the shelter of its lee where no water comes. While they fight,
 * the lake comes in there again and again. The old bell ringer sees it from the church tower and rings first; then the water runs in over the foot
 * of the knoll and the stretch of road beside it, and only its top stands clear. Everybody knows it: the goblins drop what they do and run for the top.
 * Whoever is caught is carried off, and a goblin drowns. So keep them off the ramp, or be up there before them.
 * w.lake.knoll has the state.
 * why: design/2026-12-30-everybody-wants-the-knoll
 */
import { T } from './config';
import type { FolkLine } from './folk';
import { marker } from './folk';
import { angleDiff, len } from './geom';
import { ARM, DRY, LAKE, armNow, dryNow, lakeX, lakeY, layBox, layDisc, openTo } from './lake';
import type { Mode } from './mode';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { EV, MAX_SEATS, type World } from './world';

export const KNOLL = {
  /** The dry ground at its foot, from the lake's middle: x, y and how far it reaches. */
  foot: { x: 38, y: -12, r: 9 },
  /** Its top, as LAKE.high has it, and where the goblins stand on it: rows of `row`, `gap` u apart. */
  top: LAKE.high[1], stands: { x: 36.2, y: -25.6, row: 4, gap: 1.8 },
  /** The stretch of the road that goes under with it, by x, and u/s that the water runs along it. */
  road: [30, 46], runs: 11,
  /** s from the fight's start to the first bell, s that it rings before the water comes, s that the water stays, and s of dry ground before the next bell. */
  first: 5, rings: 3.6, stays: 8, dry: 13,
  /** u from its foot that a wizard has to be for any of it. */
  near: 34,
} as const;
/** What the water does: it stays away, the bell rings, it is in. */
export const KNOLL_DOES = { dry: 0, rings: 1, in: 2 } as const;
/** Slots of w.lake.knoll: KNOLL_DOES, ticks of it, the times it has rung in this fight, and u of the road that are under water. */
const S = { does: 0, t: 1, n: 2, gap: 3 } as const;
const STOP = STOPS.findIndex((s) => s.id === 'lakeknoll');

export const knollNow = (w: World): { does: number; t: number; n: number } => { const q = w.lake!.knoll; return { does: q[S.does], t: q[S.t] / 60, n: q[S.n] }; };
/** Is a point on the knoll's top, by `r` u? */
export function onKnoll(w: World, x: number, y: number, r = 0): boolean {
  const [x1, y1, x2, y2] = KNOLL.top, lx = x - lakeX(w, 0), ly = y - lakeY(w, 0);
  return lx > x1 + r && ly > y1 + r && lx < x2 - r && ly < y2 - r;
}

/** Before the lake's own tick: whether the knoll's foot and its bit of the road are dry. */
export function tickKnoll(w: World): void {
  const q = w.lake!.knoll, f = KNOLL.foot, x = lakeX(w, f.x), y = lakeY(w, f.y), b = w.bodies, phase = w.trip!.stops[STOP * STOP_SLOTS];
  const fresh = !dryNow(w, DRY.knoll).kind;
  layDisc(w, DRY.knoll, x, y, f.r);
  let near = false;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - x, b.y[s] - y) < KNOLL.near) near = true;
  const goes = (does: number): void => { q[S.does] = does; q[S.t] = 0; };
  q[S.t]++;
  if (phase !== STOP_PHASE.fight || !near) { if (q[S.does] || q[S.n]) { goes(KNOLL_DOES.dry); q[S.n] = 0; } else q[S.t] = 0; }
  else if (q[S.does] === KNOLL_DOES.dry && q[S.t] >= T(q[S.n] ? KNOLL.dry : KNOLL.first)) { goes(KNOLL_DOES.rings); q[S.n]++; w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knollBell, who: -1, x, y, amount: KNOLL.rings }); }
  else if (q[S.does] === KNOLL_DOES.rings && q[S.t] >= T(KNOLL.rings)) goes(KNOLL_DOES.in);
  else if (q[S.does] === KNOLL_DOES.in && q[S.t] >= T(KNOLL.stays)) goes(KNOLL_DOES.dry);
  const floods = q[S.does] === KNOLL_DOES.in;
  // (a first tick finds it open)
  if (fresh) openTo(w, DRY.knoll, 1, true); else openTo(w, DRY.knoll, floods ? 0 : 1);
  // the road: only while its lane lies where it belongs, for the arm on the shore is somebody's to turn
  const arm = armNow(w, ARM.shore), home = arm.there && Math.abs(angleDiff(arm.a, 0.5)) < 0.01 && !arm.held, wide = KNOLL.road[1] - KNOLL.road[0];
  // (once somebody has hold of the arm the lane is whole again at once, or all of the road west of the water would go under with it)
  q[S.gap] = home ? Math.max(0, Math.min(wide, q[S.gap] + ((floods ? 1 : -1) * KNOLL.runs) / 60)) : 0;
  // (what lies beyond the water is a lane of its own meanwhile)
  const west = arm.x - lakeX(w, 0) - LAKE.road.long;
  layBox(w, DRY.west, lakeX(w, west), lakeY(w, 0), 0, LAKE.road.half, KNOLL.road[0] - west);
  openTo(w, DRY.west, q[S.gap] > 0 ? 1 : 0, true);
}
/** u of the lane of the shore's arm that are dry: all of it but while the water is in by the knoll. */
export function roadLong(w: World): number {
  const gap = w.lake!.knoll[S.gap];
  return gap > 0 ? armNow(w, ARM.shore).x - lakeX(w, KNOLL.road[0]) - gap : LAKE.road.long;
}

/** Enemy i of the knoll's, while the bell rings or the water is in and it isn't up there yet: where it runs to. */
function climbs(w: World, i: number): [number, number] | undefined {
  if (!w.lake || w.trip?.stop[i] !== STOP + 1 || w.lake.knoll[S.does] === KNOLL_DOES.dry || onKnoll(w, w.bodies.x[i], w.bodies.y[i], 0.6)) return undefined;
  const { x, y, row, gap } = KNOLL.stands, n = w.trip.place[i];
  return [lakeX(w, x + (n % row) * gap), lakeY(w, y + Math.floor(n / row) * gap)];
}

/** What is called from the church tower with the bell. */
export function knollLine(w: World): FolkLine | undefined {
  const { does, t, n } = knollNow(w), at = marker(w, 'reidar-0');
  if (does !== KNOLL_DOES.rings || !at || t > KNOLL.rings) return undefined;
  const text = ["That's the bell! The lake's coming in! Up on the knoll!", "Here it comes again! Up, up!", "Bell! I'd get up there, if I were you!"][(n - 1) % 3];
  return { key: `bell-${n}`, who: 'From the church tower', text, body: -1, at: [at.x, at.y] };
}

/** A lake's mode with the knoll in it. */
export const withKnoll = (m: Mode): Mode => ({
  ...m,
  enemies: { ...m.enemies, holdAt: (w, i) => climbs(w, i) ?? m.enemies?.holdAt?.(w, i) },
});
