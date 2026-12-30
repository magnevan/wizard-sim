/**
 * The test room for the last fight of "The spare sun" (sun.ts; ?room=pit): an evening meadow round the pit. The party comes up the path from the
 * south, and the fight begins as somebody comes near. A while after it is won it all begins again.
 */
import { clearHands } from './battery';
import { elementName } from './elements';
import { withEnemyMagic } from './enemy-magic';
import type { Mode } from './mode';
import { newMoment } from './moment';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { forgetFalls, tickSink } from './sink';
import { SUN_PHASE, isSunPriest, mirrorPost, newSun, setSun, sunForgets, sunRest, sunShut, sunSpares, sunTakes, tickSun, type SunSite } from './sun';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** Runes a second. */
export const PIT_ROOM = { regen: 0.5 } as const;
let found: { def: World['def']; site: SunSite } | null = null;
function siteOf(w: World): SunSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!, three = (id: string): { x: number; y: number }[] => [0, 1, 2].map((k) => m(`${id}-${k}`));
    found = { def: w.def, site: { pit: m('pit'), dais: m('dais'), mirrors: three('mirror'), posts: three('priest'), ways: [0, 1, 2, 3].map((k) => m(`way-${k}`)) } };
  }
  return found.site;
}

/** The party on the path, whole, and phase `p` ahead of them. */
function start(w: World, p: number, stand?: number): void {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = 0.75;
  }
  forgetFalls(w);
  setSun(w, siteOf(w), p, stand);
}

export const PIT_MODE: Mode = withEnemyMagic({
  id: 'pit',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); w.sun = newSun(); },
  setup: (w) => start(w, SUN_PHASE.waits),
  director: (w) => { w.enc.state[0] = 1; tickSink(w); if (tickSun(w, siteOf(w))) start(w, SUN_PHASE.waits); },
  regen: () => PIT_ROOM.regen,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!, w.moment!, w.sun!],
  share: (w, i) => sunTakes(w, i),
  unhurt: (w, i) => i >= MAX_SEATS && sunShut(w, i),
  noFreeze: isSunPriest,
  spares: sunSpares,
  onSpawn: sunForgets,
  enemies: { restAt: (w, i) => sunRest(w, siteOf(w), i), staysAt: (w, i) => mirrorPost(w, siteOf(w), i) },
  checkpoints: [
    { id: 'start', name: 'Three mirrors', apply: () => {} },
    { id: 'last', name: 'The last mirror', apply: (w) => start(w, SUN_PHASE.light, 1) },
    { id: 'edge', name: 'At the edge of the pit', apply: (w) => start(w, SUN_PHASE.edge) },
  ],
});
