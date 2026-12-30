/**
 * The test room for the last fight of "The supper bell" (bell.ts; ?room=bell): a field in the snow before a log wall, and the goblins' yard behind it.
 * A while after it is won it all begins again, with the troll as hungry as it was fed the last time.
 */
import { BELL_PHASE, bellForgets, bellPost, bellRest, isCook, isPlace, isTroll, newBell, setBell, tickBell, S, type BellSite } from './bell';
import { bellTakes, blowsAtBell, cookShut } from './bell-cook';
import { trollShut } from './bell-troll';
import { landSite } from './bell-land';
import { clearHands } from './battery';
import { elementName } from './elements';
import type { Mode } from './mode';
import { newMoment } from './moment';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { forgetFalls, tickSink } from './sink';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** Runes a second, half the width of the gate, u the wall runs to either side of it, and how far field and yard reach. */
export const BELL_ROOM = { regen: 0.5, gateHalf: 3.17, wide: 21, south: 28, north: 28 } as const;
let found: { def: World['def']; site: BellSite } | null = null;
export function bellSite(w: World): BellSite {
  if (w.trip) return landSite(w);
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!, all = (id: string, n: number): { x: number; y: number }[] => Array.from({ length: n }, (_, k) => m(`${id}-${k}`));
    found = { def: w.def, site: { gate: m('gate'), gateHalf: BELL_ROOM.gateHalf, wide: BELL_ROOM.wide, arches: all('arch', 4), home: m('troll-home'), walls: all('wall', 4), tower: m('tower'), larder: m('larder'), door: m('larder-door'), shamans: all('shaman', 2), ways: all('way', 4), south: BELL_ROOM.south, north: BELL_ROOM.north } };
  }
  return found.site;
}

/** The party where phase `p` begins, whole. */
function start(w: World, p: number, fed: boolean): void {
  const b = w.bodies, { gate } = bellSite(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = p < BELL_PHASE.yard ? w.starts[i] : [gate.x + (i - 1.5) * 1.3, gate.y - 3];
    b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = 0.75;
  }
  forgetFalls(w);
  setBell(w, bellSite(w), p, { fed });
}

export const BELL_MODE: Mode = {
  id: 'bell',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); w.bell = newBell(); },
  setup: (w) => start(w, BELL_PHASE.waits, false),
  director: (w) => { w.enc.state[0] = 1; tickSink(w); if (tickBell(w, bellSite(w))) { const st = w.bell!.state; start(w, BELL_PHASE.waits, st[S.wins] % 2 === 1); } },
  regen: () => BELL_ROOM.regen,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!, w.moment!, w.bell!],
  share: (w, i) => bellTakes(w, i),
  unhurt: (w, i) => i >= MAX_SEATS && (cookShut(w, i) || trollShut(w, i)),
  struck: blowsAtBell,
  noFreeze: (w, i) => isTroll(w, i) || isPlace(w, i),
  spares: (w, i) => isTroll(w, i) || isCook(w, i),
  planted: (w, i) => isTroll(w, i),
  onSpawn: bellForgets,
  enemies: {
    restAt: (w, i) => bellRest(w, bellSite(w), i),
    standoff: (w, i) => bellPost(w, bellSite(w), i),
    shotRange: (w, i) => (bellPost(w, bellSite(w), i) ? 24 : undefined),
  },
  checkpoints: [
    { id: 'gate', name: 'The gate', apply: () => {} },
    { id: 'yard', name: 'The kitchen yard', apply: (w) => start(w, BELL_PHASE.yard, false) },
    { id: 'larder', name: 'The larder is empty', apply: (w) => start(w, BELL_PHASE.larder, false) },
    { id: 'gate-fed', name: 'The gate, and a troll that has eaten', apply: (w) => start(w, BELL_PHASE.waits, true) },
    { id: 'larder-fed', name: 'Lids on', apply: (w) => start(w, BELL_PHASE.larder, true) },
  ],
};
