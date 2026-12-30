/**
 * "The evening class" on its land (land-tales.ts `class`): the last fight of class.ts in the open mine, and the classes along the roads (lessons.ts).
 * Whichever of those the party has closed, Vidar has lost: its row's rods are dark. He and his class are laid out only while somebody is near.
 * why: design/2026-12-30-close-a-class-and-he-loses-it, code/2026-12-29-a-fight-room-on-a-land
 */
import { CLASS_DEEDS, CLASS_PHASE, classAgain, classAsleep, classFlees, classForgets, classNow, classRest, classSleeps, classWakes, isVidar, newKlass, rowOf, tickClass, vidarShut, vidarTakes, type ClassSite } from './class';
import { marker } from './folk';
import { len } from './geom';
import { closedNow, lessonRest, tagPupils, tickLessons } from './lessons';
import type { Mode } from './mode';
import { markerOf } from './room';
import { STOP_PHASE } from './trip-stops';
import { MAX_SEATS, type World } from './world';

/** u from the crystal that somebody has to be for him to be there, and for his fight to be theirs. */
export const CLASS_LAND = { near: 66, fights: 40 } as const;
export const inClass = (w: World): boolean => !!w.klass && !!w.trip && !!marker(w, 'tale-class');
let found: { def: World['def']; site: ClassSite } | null = null;
/** Where his fight stands, by the markers of the room: the test room's, or a land's. */
export function classSite(w: World): ClassSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!;
    found = { def: w.def, site: { crystal: m('crystal-0'), saws: m('vidar-0'), rows: [1, 2, 3].map((k) => m(`row-${k}`)), late: [m('late-0'), m('late-1')], bell: m('bell-0') } };
  }
  return found.site;
}
function byMine(w: World, d: number): boolean {
  const c = classSite(w).crystal, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - c.x, b.y[s] - c.y) < d) return true;
  return false;
}
/** Is this fight, its words and its hints anything to one of these seats? In the test room it is to all. */
export const nearClass = (w: World, seats: readonly number[]): boolean => {
  if (!w.klass || !w.trip) return !!w.klass;
  const c = classSite(w).crystal, b = w.bodies;
  return seats.some((s) => len(b.x[s] - c.x, b.y[s] - c.y) < CLASS_LAND.near);
};
const on = (w: World): boolean => { const p = classNow(w)!.phase; return !classAsleep(w) && p !== CLASS_PHASE.waits && p !== CLASS_PHASE.won; };
/** How the mine's stop stands (STOP_PHASE), by its fight. */
export function minePhase(w: World): number {
  return classNow(w)!.phase === CLASS_PHASE.won ? STOP_PHASE.won : !byMine(w, CLASS_LAND.near) ? STOP_PHASE.ahead : on(w) && byMine(w, CLASS_LAND.fights) ? STOP_PHASE.fight : STOP_PHASE.laid;
}
/** Would somebody at a point be in his fight? */
export function mineFight(w: World, x: number, y: number): boolean {
  if (!inClass(w) || !on(w)) return false;
  const c = classSite(w).crystal;
  return len(x - c.x, y - c.y) < CLASS_LAND.fights;
}
/** Everybody was down there: the round begins again. */
export const mineAgain = (w: World): void => { if (inClass(w)) classAgain(w, classSite(w)); };

/** A road that may have the evening class on it. `lurks`: who hasn't noticed the party (trip.ts). */
export function withClass(m: Mode, lurks: (w: World, i: number) => boolean): Mode {
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-class') && !!markerOf(w.def, 'crystal-0');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) { w.klass = newKlass(); classSleeps(w, classSite(w)); } },
    director: (w) => {
      m.director(w);
      if (!w.klass) return;
      const site = classSite(w);
      tagPupils(w);
      if (byMine(w, CLASS_LAND.near)) { classWakes(w, site, closedNow(w)); if (!classAsleep(w)) tickClass(w, site); } else classSleeps(w, site);
      tickLessons(w, lurks, CLASS_LAND.near);
    },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.klass ? [w.klass] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.klass ? [CLASS_DEEDS] : [])],
    share: (w, i, src, els, at, scale, spell) => vidarTakes(w, i, src, els, at, scale, spell) * (m.share?.(w, i, src, els, at, scale, spell) ?? 1),
    unhurt: (w, i) => vidarShut(w, i) || (m.unhurt?.(w, i) ?? false),
    noFreeze: (w, i) => isVidar(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => isVidar(w, i) || (m.spares?.(w, i) ?? false),
    planted: (w, i) => isVidar(w, i) || (m.planted?.(w, i) ?? false),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.klass) classForgets(w, i); },
    enemies: { ...m.enemies, restAt: (w, i) => (w.klass ? (rowOf(w, i) ? classFlees(w, classSite(w), i) ?? classRest(w, classSite(w), i) : lessonRest(w, i, lurks)) : undefined) ?? m.enemies?.restAt?.(w, i) },
  };
}
