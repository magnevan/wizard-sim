/**
 * The test room for the last fight of "The evening class" (class.ts; ?room=class): the chalk mine over a village. The party comes in by the
 * cutting, and the fight begins as somebody walks up to the crystal. A while after it is won it all begins again.
 */
import { clearHands } from './battery';
import { CLASS_PHASE, ROW, classFlees, classForgets, classRest, isVidar, newKlass, setClass, tickClass, vidarShut, vidarTakes, type ClassSite } from './class';
import { elementName } from './elements';
import type { Mode } from './mode';
import { momentAgain, newMoment } from './moment';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { forgetFalls, tickSink } from './sink';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** Runes a second. */
export const CLASS_ROOM = { regen: 0.5 } as const;
let found: { def: World['def']; site: ClassSite } | null = null;
function siteOf(w: World): ClassSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!;
    found = { def: w.def, site: { crystal: m('crystal-0'), saws: m('vidar-0'), rows: [1, 2, 3].map((k) => m(`row-${k}`)), late: [m('late-0'), m('late-1')], bell: m('bell-0') } };
  }
  return found.site;
}

/** The party in the cutting, whole, and round `p` ahead of them; `closed`: the classes they have closed on the way (class.ts). */
function start(w: World, p: number, closed = 0): void {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = 0.75;
  }
  forgetFalls(w); momentAgain(w, ['slides', 'runs', 'staffBreaks']);
  setClass(w, siteOf(w), p, closed);
}

export const CLASS_MODE: Mode = {
  id: 'class',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); w.klass = newKlass(); },
  setup: (w) => start(w, CLASS_PHASE.lesson),
  director: (w) => { w.enc.state[0] = 1; tickSink(w); if (tickClass(w, siteOf(w))) start(w, CLASS_PHASE.lesson); },
  regen: () => CLASS_ROOM.regen,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!, w.moment!, w.klass!],
  share: vidarTakes,
  unhurt: vidarShut,
  noFreeze: isVidar,
  spares: isVidar,
  planted: isVidar,
  onSpawn: classForgets,
  enemies: { restAt: (w, i) => classFlees(w, siteOf(w), i) ?? classRest(w, siteOf(w), i) },
  checkpoints: [
    { id: 'start', name: 'The lesson', apply: () => {} },
    { id: 'place', name: 'The place he prepared', apply: (w) => start(w, CLASS_PHASE.place) },
    { id: 'all', name: 'Everything he knows', apply: (w) => start(w, CLASS_PHASE.all) },
    { id: 'closed', name: 'With two classes closed', apply: (w) => start(w, CLASS_PHASE.lesson, (1 << ROW.water) | (1 << ROW.cold)) },
  ],
};
