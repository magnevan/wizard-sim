/**
 * The test room for the lake (lake.ts, landlord.ts; ?room=lake): the drowned village on its floor, and the Landlord round its square. The
 * party stands in the square. With everybody down the round they were at starts over, and a while after he is beaten all of it does.
 */
import { clearHands } from './battery';
import { T } from './config';
import { elementName } from './elements';
import { calmLake, holdAtWater, newLake, squareX, squareY, tickLake } from './lake';
import { LANDLORD, LORD, isLandlord, landlordNow, landlordSafe, newLandlord, safe, setLandlord, tenantTarget, tickLandlord } from './landlord';
import type { Mode } from './mode';
import { momentAgain, newMoment } from './moment';
import { getUp } from './rally';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** enc.state: [1] ticks everybody has been down, [2] whether nobody fights here (the lake alone). */
const DOWN = 1, CALM = 2;
/** Where the party stands in the square, u from its middle. */
const STAND = [[-3, -4], [3, -4], [-5, -1], [5, -1]] as const;

/** The party on their feet, and round `r` ahead of them. */
function start(w: World, r: number, fresh: boolean): void {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = r ? safe(w, i) : [squareX(w) + STAND[i][0], squareY(w) + STAND[i][1]];
    b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  }
  forgetFalls(w);
  setLandlord(w, r, fresh);
  if (fresh) momentAgain(w, ['armTorn', 'armSlips', 'lordSits']);
}

function director(w: World): void {
  const st = w.enc.state;
  st[0] = 1;
  tickSink(w);
  if (st[CALM]) { tickLake(w); return; }
  const now = landlordNow(w)!;
  if (now.does === LORD.beaten) {
    st[DOWN] = 0;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, 0.5);
    forgetFalls(w);
    if (now.t > LANDLORD.over) { start(w, 0, true); return; }
  } else if (allDown(w)) { if (++st[DOWN] >= T(LANDLORD.again)) { st[DOWN] = 0; start(w, now.round, false); } } else st[DOWN] = 0;
  tickLandlord(w); tickLake(w);
}

export const LAKE_MODE: Mode = {
  id: 'lake',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); w.lake = newLake(w); w.landlord = newLandlord(); w.moment = newMoment(MAX_SEATS); },
  setup: (w) => start(w, 0, true),
  director,
  late: holdAtWater,
  regen: () => 0.5,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!, w.lake!, w.landlord!, w.moment!],
  unhurt: landlordSafe,
  noFreeze: isLandlord,
  spares: isLandlord,
  enemies: { target: tenantTarget },
  checkpoints: [
    { id: 'start', name: 'The wave', apply: () => {} },
    { id: 'church', name: 'The church', apply: (w) => start(w, 1, true) },
    { id: 'dropped', name: 'The arm on the ground', apply: (w) => start(w, 2, true) },
    { id: 'calm', name: 'Only the lake', apply: (w) => {
      const b = w.bodies;
      start(w, 0, true); w.enc.state[CALM] = 1;
      for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
      calmLake(w);
      for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) [b.x[i], b.y[i]] = w.starts[i];
    } },
  ],
};
