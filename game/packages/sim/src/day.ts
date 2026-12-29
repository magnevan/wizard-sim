/**
 * The hour in the opening: a morning before sunrise at its start, evening as it ends. One number that only ever rises, moved on
 * by how far the party has come and never in a jump, so everybody sees the same light, a late joiner and a rollback too. What each
 * hour looks like is the client's (world/hours.ts). why: design/2026-12-24-a-day-in-the-opening
 */
import { BEND_PHASE, bendPhase } from './bend';
import { T } from './config';
import { drumOver } from './drum';
import { RING_PHASE, RS, ringPhase } from './court-ring';
import { len } from './geom';
import { HOME, goingHome, homeDusk } from './homecoming';
import { isHarbor } from './harbor';
import { LAMP_PHASE, lampPhase } from './lighthouse';
import { MAIN_PHASE, mainPhase } from './main-gate';
import type { Mode } from './mode';
import { LESSON_PHASE, TS, benchAt } from './teaching';
import { MAX_SEATS, type Day, type World } from './world';
import { yardNear } from './yard-gate';

/** The hours by name. `night` is a camp's alone (night-camp.ts); `late` is the night somebody walks about in, where a land's story has one (land-tales.ts Tale.hours). Between the storm and the sunset the morning's gold comes back. */
export const HOUR = { night: -1, dark: 0, sunrise: 1, gold: 2, storm: 3, clear: 4, sunset: 5, dusk: 6, late: 7 } as const;
/** Is it so dark that what goes about at night is out? (Not on a land where it is always day.) */
export const isDark = (w: World): boolean => (w.day?.pos[0] ?? 0) >= HOUR.dusk + 0.6;
export const DAY = {
  /** s from each hour to the next: to sunrise, the gold, the storm, the clearing, the sunset. */
  takes: [75, 50, 25, 50, 70],
  /** How far toward sunrise it gets once the lanterns have burst; the rest waits for the yard. */
  first: 0.7,
  /** u from the lanterns' bench: a start further off than this with nothing done yet (a dev start at a point) is in the gold. */
  court: 60,
  /** How much faster than the evening ever falls an hour that is behind it may go. */
  catchUp: 1.5,
} as const;

/** w.day.pos slots: the hour, and 1 once it has been set for where this play began. */
const DP = { hour: 0, set: 1 } as const;
export const newDay = (): Day => ({ pos: new Float64Array(2) });

/** The hour that belongs to how far they have come. */
function due(w: World): number {
  if (goingHome(w)) return HOUR.sunset + homeDusk(w);
  // (the court's fight has it too, for a party that ran past the bend)
  if (bendPhase(w) === BEND_PHASE.won || (ringPhase(w) !== RING_PHASE.whole && w.ring!.state[RS.look] > 0)) return HOUR.sunset;
  if (isHarbor(w) && lampPhase(w) === LAMP_PHASE.mended) return HOUR.clear;
  if (mainPhase(w) >= MAIN_PHASE.push) return HOUR.storm;
  if (drumOver(w)) return HOUR.gold;
  if (yardNear(w)) return HOUR.sunrise;
  return w.teach!.state[TS.phase] === LESSON_PHASE.on ? HOUR.dark : DAY.first;
}

/** Did this play begin somewhere along the way, with nothing of it done? */
function startsAway(w: World): boolean {
  const at = benchAt(w)!, b = w.bodies;
  let near = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) near = Math.min(near, len(b.x[i] - at.x, b.y[i] - at.y));
  return near < Infinity && near > DAY.court;
}

/** The hour now, HOUR's numbers and between; undefined in a world whose light stands still. */
export function dayHour(w: World): number | undefined {
  if (!w.day || w.day.pos[DP.set]) return w.day?.pos[DP.hour];
  const to = due(w);
  return Math.max(w.day.pos[DP.hour], to === HOUR.dark && startsAway(w) ? HOUR.gold : to);
}

function tickDay(w: World): void {
  const pos = w.day!.pos, to = due(w), h = dayHour(w)!;
  pos[DP.hour] = h; pos[DP.set] = 1;
  if (to <= h) return;
  // (hurried on if they are more than an hour ahead of it; the evening keeps homecoming.ts's own pace, and can catch up with it)
  const step = h >= HOUR.sunset ? DAY.catchUp / T(HOME.dusk.fast) : Math.max(1, to - h) / T(DAY.takes[Math.floor(h)]);
  pos[DP.hour] = Math.min(to, h + step);
}

/** A world whose hour goes by as the party comes on, over all its own rules. */
export function withDay(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.home && w.teach) w.day = newDay(); },
    director: (w) => { m.director(w); if (w.day) tickDay(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.day ? [w.day] : [])],
    checkpoints: (m.checkpoints ?? []).map((c) => (c.id === 'freeplay' ? { ...c, apply: (w) => { c.apply(w); if (w.day) w.day.pos[DP.hour] = HOUR.gold; } } : c)),
  };
}
