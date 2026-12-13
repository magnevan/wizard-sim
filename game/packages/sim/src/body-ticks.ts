/**
 * The bodies' per-tick upkeep: pushing apart, doubles vanishing, dummies healing and downed wizards getting up.
 */
import { possessed } from './possess';
import { BODY, STRUCT, T } from './config';
import { len } from './geom';
import { collideWalls } from './walls';
import { ARCHETYPES } from './archetypes';
import { phased } from './guards';
import { EV, KIND, MAX_SEATS, WARD, alive, type World } from './world';

/** Bodies nothing moves: the Sanctum's dummies, and rooted archetypes (brambles, vine knots). */
export const fixedBody = (w: World, i: number): boolean => possessed(w, i) || w.bodies.kind[i] === KIND.dummy || (w.bodies.kind[i] === KIND.enemy && !!ARCHETYPES[w.bodies.arch[i]].rooted);

/** How far enemies keep from body `i`'s centre: its radius, or out to the slabs while it wears stone armour. */
export function keepOut(w: World, i: number): number {
  const r = w.bodies.r[i];
  return i < MAX_SEATS && w.seats.ward[i] === WARD.stone ? Math.max(r, STRUCT.slabRing) : r;
}

/** Bodies push apart (enemies stop at a stone-armoured wizard's slabs), and everyone stays in the arena. Dummies are rooted. */
export function collide(w: World): void {
  const b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i)) continue;
    for (let j = i + 1; j < b.kind.length; j++) {
      if (!alive(w, j) || phased(w, i) || phased(w, j)) continue; // the Prism's Phase drifts through bodies
      const enemyI = b.kind[i] === KIND.enemy, enemyJ = b.kind[j] === KIND.enemy;
      const ri = enemyJ && !enemyI ? keepOut(w, i) : b.r[i], rj = enemyI && !enemyJ ? keepOut(w, j) : b.r[j];
      const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = len(dx, dy), min = ri + rj;
      if (d >= min || d < 1e-9) continue;
      const wi = fixedBody(w, i) ? 0 : 1, wj = fixedBody(w, j) ? 0 : 1;
      const tot = wi + wj || 1, push = min - d, ux = dx / d, uy = dy / d;
      b.x[i] -= (ux * push * wi) / tot; b.y[i] -= (uy * push * wi) / tot;
      b.x[j] += (ux * push * wj) / tot; b.y[j] += (uy * push * wj) / tot;
    }
  }
  collideWalls(w);
  for (let i = 0; i < b.kind.length; i++) {
    b.x[i] = Math.max(-w.dims.w / 2 + b.r[i], Math.min(w.dims.w / 2 - b.r[i], b.x[i]));
    b.y[i] = Math.max(-w.dims.h / 2 + b.r[i], Math.min(w.dims.h / 2 - b.r[i], b.y[i]));
  }
}

/** Doubles that are destroyed vanish. */
export function tickDoubles(w: World): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (b.kind[i] !== KIND.double || b.hp[i] > 0) continue;
    b.kind[i] = KIND.none;
    w.events.push({ tick: w.clock[0], kind: 'blink', who: i, x: b.x[i], y: b.y[i], x2: b.x[i], y2: b.y[i] });
  }
}

/** Dummies heal back to full after a quiet spell; outside an encounter, downed wizards get straight back up. */
export function tickHealth(w: World): void {
  const b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] === KIND.dummy) {
      if (b.hp[i] < b.maxHp[i] && w.clock[0] - b.lastHit[i] > T(BODY.dummyResetAfter)) b.hp[i] = b.maxHp[i];
      if (b.hp[i] < 1) b.hp[i] = 1;
    } else if (b.kind[i] === KIND.wizard && b.hp[i] <= 0 && w.enc.state[0] && !b.downed[i]) {
      // In waves a downed wizard is out until the wave ends.
      b.downed[i] = 1; b.hp[i] = 0; b.burn[i] = 0;
      if (b.heldBy[i] >= 0) b.heldBy[i] = -1;
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], ev: EV.downed, text: 'downed' });
    } else if (b.kind[i] === KIND.wizard && b.hp[i] <= 0 && !w.enc.state[0]) {
      b.hp[i] = b.maxHp[i];
      b.burn[i] = b.frozen[i] = b.stun[i] = 0; b.chill[i] = 0;
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], ev: EV.downed, text: 'downed' });
    }
  }
}
