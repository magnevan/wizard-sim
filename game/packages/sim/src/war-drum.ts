/**
 * The goblins' war drums: one stands in a camp and does nothing until a fight is on near it. Then an ordinary goblin runs to
 * it and beats it, and if he gets to beat it long enough, more come in from past the edge of the screen (jobs.ts callHelp).
 * Killing him, knocking him off it or breaking the drum stops that; the next goblin to run there starts from the beginning.
 *
 * The drum is a body like any other. Its `ai` is approach while nobody is at it, with `aiT` the ticks until one may go, and
 * windup while one is, with `aiT` the ticks he has been away from it, slamY his body, and grabHp the ticks he has beaten it. slamX is how
 * often it has called. why: design/2026-12-26-war-drums
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T, WAR_DRUM } from './config';
import { atan2Turns } from './trig';
import { len } from './geom';
import { callHelp, mayCall } from './jobs';
import { AI, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

/** The drum each body is on its way to or beats, this tick; -1 for none. */
const goesTo = new Int16Array(MAX_BODIES).fill(-1);
/** The drum body i goes to this tick (after planWarDrums). */
export const drumFor = (i: number): number => goesTo[i];

const fit = (w: World, i: number): boolean => { const b = w.bodies; return b.kind[i] === KIND.enemy && b.hp[i] > 0 && !b.stun[i] && !b.frozen[i] && !b.down[i] && !b.root[i]; };

/** Where body i beats drum d from, on the side he comes from, and which way he looks there. */
export function drumPlace(w: World, d: number, i: number): { at: [number, number]; face: number } {
  const b = w.bodies, dx = b.x[i] - b.x[d], dy = b.y[i] - b.y[d], l = len(dx, dy) || 1, off = b.r[d] + b.r[i] + WAR_DRUM.gap;
  return { at: [b.x[d] + (dx / l) * off, b.y[d] + (dy / l) * off], face: atan2Turns(-dy, -dx) };
}

/** Whoever beats drum d right now, or -1. */
export function beater(w: World, d: number): number {
  const b = w.bodies, i = b.slamY[d];
  return b.arch[d] === ARCH.wardrum && b.ai[d] === AI.windup && b.hp[d] > 0 && fit(w, i) && len(b.x[i] - b.x[d], b.y[i] - b.y[d]) <= b.r[d] + b.r[i] + WAR_DRUM.gap + 0.55 ? i : -1;
}
/** How far drum d is towards calling, 0..1. */
export const drumCall = (w: World, d: number): number => Math.min(1, w.bodies.grabHp[d] / T(WAR_DRUM.beats));

/** The nearest ordinary goblin who is in the fight, but not at blows with a wizard; -1 if there is none. */
function volunteer(w: World, d: number): number {
  const b = w.bodies;
  let best = -1, bd: number = WAR_DRUM.from;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    const t = b.target[i];
    if (!ARCHETYPES[b.arch[i]].drums || !fit(w, i) || b.ai[i] !== AI.approach || goesTo[i] >= 0 || t < 0 || t >= MAX_SEATS || len(b.x[t] - b.x[d], b.y[t] - b.y[d]) > WAR_DRUM.fight || len(b.x[t] - b.x[i], b.y[t] - b.y[i]) < WAR_DRUM.busy) continue;
    const l = len(b.x[i] - b.x[d], b.y[i] - b.y[d]);
    if (l < bd) { bd = l; best = i; }
  }
  return best;
}

/** Every drum's tick, before the enemies move: who goes to it, how long he has beaten it, and the call. */
export function planWarDrums(w: World): void {
  const b = w.bodies;
  goesTo.fill(-1);
  for (let d = MAX_SEATS; d < b.kind.length; d++) {
    if (b.kind[d] !== KIND.enemy || b.arch[d] !== ARCH.wardrum || b.hp[d] <= 0) continue;
    if (b.ai[d] === AI.windup) {
      const i = b.slamY[d], at = beater(w, d) === i;
      b.aiT[d] = at ? 0 : b.aiT[d] + 1;
      if (!fit(w, i) || !ARCHETYPES[b.arch[i]].drums || b.aiT[d] > T(b.grabHp[d] ? WAR_DRUM.off : WAR_DRUM.late)) { rest(w, d, WAR_DRUM.again); continue; }
      goesTo[i] = d;
      if (at && ++b.grabHp[d] >= T(WAR_DRUM.beats)) { callHelp(w, d); rest(w, d, WAR_DRUM.rests); goesTo[i] = -1; }
      continue;
    }
    const i = mayCall(w, d) ? volunteer(w, d) : -1;
    // the first time it waits for a fight; after a call the time runs by itself
    if (b.aiT[d] > 0) { if (i >= 0 || b.slamX[d] > 0) b.aiT[d]--; continue; }
    if (i < 0) continue;
    b.ai[d] = AI.windup; b.aiT[d] = 0; b.grabHp[d] = 0; b.slamY[d] = i; goesTo[i] = d;
  }
}

function rest(w: World, d: number, s: number): void {
  const b = w.bodies;
  b.ai[d] = AI.approach; b.aiT[d] = T(s); b.grabHp[d] = 0;
}
