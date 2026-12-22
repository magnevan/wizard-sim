/**
 * Downed wizards and getting them up again, the same in Survive (survive.ts) and in the battery's fight
 * (battery-waves.ts): a friend rallies you, or the fight does (its part is won, or everyone is down and it starts over).
 */
import { canAct } from './cast';
import { PERKS, T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { possessed } from './possess';
import { EV, KIND, MAX_SEATS, PHASE, rallyOf, type World } from './world';

/** Wizards in the game who aren't downed. */
export const wizardsUp = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s]) n++; return n; };

/** Seat `d` gets up with `share` of its health, rid of what ailed it. */
export function getUp(w: World, d: number, share: number): void {
  const b = w.bodies;
  b.downed[d] = 0; b.hp[d] = b.maxHp[d] * share;
  b.burn[d] = b.frozen[d] = b.stun[d] = b.down[d] = 0; b.chill[d] = 0;
}

/** Seat `s` can rally right now: up, and with hands and mind free (not casting, swinging, blocking or held). */
function canRally(w: World, s: number): boolean {
  const b = w.bodies, se = w.seats;
  if (!se.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) return false;
  if (!canAct(w, s) || b.heldBy[s] >= 0 || possessed(w, s)) return false;
  return !(se.phase[s] !== PHASE.idle || se.handT[s] || se.blowT[s] || se.specT[s] || se.guardT[s] || se.linkTo[s] >= 0);
}
/** Seat `s` took a hit since the last tick. */
const justHit = (w: World, s: number): boolean => w.bodies.lastHit[s] > 0 && w.bodies.lastHit[s] >= w.clock[0] - 1;

/**
 * Rally (every wizard can, in Survive and in the battery's fight): a wizard who stands within PERKS.rallyRange of a downed ally, hands free, fills
 * that ally's ring; after PERKS.rallyTime the ally gets up with PERKS.rallyHp of their health. Your
 * own break (a cast, a weapon move, a block, a grab, a stun, stepping away) empties the ring; a hit
 * only drains PERKS.rallyDrain of it, so one arrow doesn't undo a nearly finished rally.
 * Two rescuers don't fill it faster: one is enough, and the other can cover them.
 */
export function tickRally(w: World): void {
  const r = rallyOf(w), b = w.bodies, tick = w.clock[0];
  if (!r) return;
  for (let d = 0; d < MAX_SEATS; d++) {
    if (b.kind[d] !== KIND.wizard || !b.downed[d]) { r.rally[d] = 0; r.rallyBy[d] = -1; continue; }
    let by = -1;
    // whoever was already rallying keeps it while they can; otherwise the first able seat in range
    const keep = r.rallyBy[d];
    const inRange = (s: number) => len(b.x[s] - b.x[d], b.y[s] - b.y[d]) <= PERKS.rallyRange;
    if (keep >= 0 && canRally(w, keep) && inRange(keep)) by = keep;
    else for (let s = 0; s < MAX_SEATS && by < 0; s++) if (s !== d && b.team[s] === b.team[d] && canRally(w, s) && inRange(s)) by = s;
    if (by < 0 || by !== keep) {
      if (r.rally[d] > T(0.25) && keep >= 0) w.events.push({ tick, kind: 'fizzle', who: d, src: keep, x: b.x[d], y: b.y[d], ev: EV.rallyBroken, text: 'rally broken' });
      r.rally[d] = 0;
    }
    r.rallyBy[d] = by;
    if (r.rallyCd[d] > 0) r.rallyCd[d]--;
    if (by >= 0 && justHit(w, by)) { // the ring doesn't fill while you're hit, and each hit drains some
      if (!r.rallyCd[d]) { r.rally[d] = Math.max(0, r.rally[d] - T(PERKS.rallyDrain)); r.rallyCd[d] = T(PERKS.rallyDrainGap); }
      continue;
    }
    if (by < 0 || ++r.rally[d] < T(PERKS.rallyTime)) continue;
    getUp(w, d, PERKS.rallyHp);
    r.rally[d] = 0; r.rallyBy[d] = -1;
    w.events.push({ tick, kind: 'burst', who: d, src: by, x: b.x[d], y: b.y[d], amount: 1.2, look: EL.life, ev: EV.rally, text: 'Rally' });
    w.events.push({ tick, kind: 'heal', who: d, src: by, x: b.x[d], y: b.y[d], amount: 0, look: EL.life, text: 'RALLIED' });
  }
}
