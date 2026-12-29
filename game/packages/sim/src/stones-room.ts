/**
 * The test room for the stag at the old stones (stag.ts; ?room=stag): a clearing in a wood at night, a ring of stones with lamps between
 * them, and the antlers lying where the party comes in. With everybody down for a moment the round they were at starts over, and a
 * while after the stag has its antlers back, all of it does.
 */
import { clearHands } from './battery';
import { THING, layThing, moveThing, thingOf, withCarry } from './carry';
import { T } from './config';
import { elementName } from './elements';
import type { Mode } from './mode';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { STAG, STAG_PHASE, giveAntlers, stagPhase, stagRound, stagT, startStag, withStag } from './stag';
import { KIND, MAX_SEATS, fillSeat, newSinks, type World } from './world';

/** s from the stag's antlers to the room's next beginning. */
const OVER = 14;
/** enc.state: [1] ticks everybody has been down. */
const DOWN = 1;

/** The party at the way in, whole, and round `r` ahead of them. */
function start(w: World, r: number): void {
  const b = w.bodies, by = markerOf(w.def, 'antlers')!, lies = thingOf(w, THING.antlers);
  if (lies) moveThing(w, lies.k, by.x, by.y); else layThing(w, THING.antlers, by.x, by.y);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  }
  forgetFalls(w);
  startStag(w, r, r ? STAG_PHASE.fight : STAG_PHASE.quiet);
}

function director(w: World): void {
  const st = w.enc.state;
  st[0] = 1;
  tickSink(w);
  // (won, even if everybody fell with it)
  if (stagPhase(w) >= STAG_PHASE.kneels) { st[DOWN] = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, 0.5); forgetFalls(w); }
  else if (allDown(w)) { if (++st[DOWN] >= T(STAG.again)) { st[DOWN] = 0; start(w, stagRound(w)); } return; }
  st[DOWN] = 0;
  if (stagPhase(w) === STAG_PHASE.over && stagT(w) > T(OVER)) start(w, 0);
}

export const STAG_MODE: Mode = withCarry(withStag({
  id: 'stag',
  shaping: true,
  hunts: true,
  navRoom: true,
  state: (w) => { w.wilds = newSinks(); },
  setup: (w) => start(w, 0),
  director,
  regen: () => 0.5,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!],
  checkpoints: [
    { id: 'start', name: 'The herd', apply: () => {} },
    { id: 'wolves', name: 'The wolves', apply: (w) => start(w, 1) },
    { id: 'broken', name: 'The broken stones', apply: (w) => start(w, 2) },
  ],
}), giveAntlers);
