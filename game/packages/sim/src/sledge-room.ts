/**
 * The test room for the last fight of "The war" (sledge.ts; ?room=sledge): the slope before a small fort in the mountain pass. The party
 * comes out by the fort's gate, and the fight begins as somebody walks up the slope. A while after it is won it all begins again.
 */
import { clearHands } from './battery';
import { bucketForgets, newBuckets } from './buckets';
import { elementName } from './elements';
import type { Mode } from './mode';
import { newMoment } from './moment';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { forgetFalls, tickSink } from './sink';
import { SLEDGE_PHASE, blowsAtIce, isLord, lordShut, lordTakes, newSledge, setSledge, sledgeForgets, sledgeRest, tickSledge, type SledgeSite } from './sledge';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** Runes a second, and half the width of the gate, u. */
export const SLEDGE_ROOM = { regen: 0.5, gateHalf: 4 } as const;
let found: { def: World['def']; site: SledgeSite } | null = null;
function siteOf(w: World): SledgeSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!;
    found = { def: w.def, site: { top: m('sledge-top'), gate: m('sledge-gate'), holes: [m('hole-0'), m('hole-1')], ways: [0, 1, 2, 3].map((k) => m(`way-${k}`)), behind: m('behind-0'), gateHalf: SLEDGE_ROOM.gateHalf } };
  }
  return found.site;
}

/** The party at the gate, whole, and phase `p` ahead of them. */
function start(w: World, p: number): void {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = 0.75;
  }
  forgetFalls(w);
  setSledge(w, siteOf(w), p);
}

export const SLEDGE_MODE: Mode = {
  id: 'sledge',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); w.sledge = newSledge(); w.buckets = newBuckets(); },
  setup: (w) => start(w, SLEDGE_PHASE.waits),
  director: (w) => { w.enc.state[0] = 1; tickSink(w); if (tickSledge(w, siteOf(w))) start(w, SLEDGE_PHASE.waits); },
  regen: () => SLEDGE_ROOM.regen,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!, w.moment!, w.sledge!, w.buckets!],
  share: lordTakes,
  unhurt: (w, i) => i >= MAX_SEATS && lordShut(w, i),
  struck: blowsAtIce,
  noFreeze: isLord,
  spares: isLord,
  planted: isLord,
  onSpawn: (w, i) => { sledgeForgets(w, i); bucketForgets(w, i); },
  enemies: { restAt: (w, i) => sledgeRest(w, siteOf(w), i) },
  checkpoints: [
    { id: 'start', name: 'They came in lines', apply: () => {} },
    { id: 'wagon', name: 'The wagon', apply: (w) => start(w, SLEDGE_PHASE.wagon) },
    { id: 'foot', name: 'The warlord on foot', apply: (w) => start(w, SLEDGE_PHASE.foot) },
  ],
};
