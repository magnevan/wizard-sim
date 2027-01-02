/**
 * May the view go and look at something? Not while a goblin is about to hit somebody: a look waits for a gap, and if none
 * comes for LOOKS.waits s it lets it be. Worked out from the world, so everybody's view goes at the same moment.
 * why: design/2026-12-24-the-view-waits-for-a-gap
 */
import { ARCHETYPES, ATTACK } from './archetypes';
import { BODY, T } from './config';
import { len } from './geom';
import { fromAfar } from './jobs';
import { AI, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, type World } from './world';

export const LOOKS = {
  /** s nobody can be hit within, for a look to begin; the longest it waits for that. */
  gap: 2, waits: 10,
  /** u from a wizard within which an enemy's arrow or bolt in the air counts. */
  flies: 14,
} as const;

/** s until enemy i, which is after wizard t, can have hit them, if it goes straight at it. */
function untilHit(w: World, i: number, t: number): number {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], ai = b.ai[i], d = len(b.x[t] - b.x[i], b.y[t] - b.y[i]);
  if (ai === AI.dash || ai === AI.grab) return 0;
  if (ai === AI.windup && a.attack !== ATTACK.call) return a.windup - b.aiT[i] / T(1);
  if (a.attack === ATTACK.none || a.attack === ATTACK.call) return Infinity;
  const ranged = fromAfar(a.attack), short = ranged ? d - a.reach : d - b.r[i] - b.r[t] - a.reach;
  const rests = ai === AI.cooldown ? Math.max(0, a.cooldown - b.aiT[i] / T(1)) : 0, walks = short > 0 ? short / Math.max(0.1, a.speed * b.speedMult[i] * BODY.pace) : 0;
  return Math.max(rests, walks) + a.windup;
}

/** Can an enemy hit a wizard within `s` s, of those within `r` u of (x, y)? */
export function hitSoon(w: World, x: number, y: number, r: number, s: number = LOOKS.gap): boolean {
  const b = w.bodies, m = w.missiles;
  const counts = (t: number): boolean => t >= 0 && t < MAX_SEATS && w.seats.active[t] === 1 && b.kind[t] === KIND.wizard && !b.downed[t] && len(b.x[t] - x, b.y[t] - y) <= r;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0 || ARCHETYPES[b.arch[i]].passive || b.frozen[i] || b.stun[i] || b.down[i] || !counts(b.target[i])) continue;
    if (untilHit(w, i, b.target[i]) <= s) return true;
  }
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!m.alive[j] || m.owner[j] < 0 || b.kind[m.owner[j]] !== KIND.enemy) continue;
    for (let t = 0; t < MAX_SEATS; t++) if (counts(t) && len(b.x[t] - m.x[j], b.y[t] - m.y[j]) < LOOKS.flies && (b.x[t] - m.x[j]) * m.vx[j] + (b.y[t] - m.y[j]) * m.vy[j] > 0) return true;
  }
  return false;
}
