/**
 * Which casts each wizard has used (w.seats.used), so that a prompt that only teaches a cast goes for good once that
 * wizard has made it (client battery-text.ts, ambush-text.ts). Read from each tick's events.
 * why: code/2026-12-23-prompts-gone-once-used
 */
import { specOf } from './cast';
import { EL } from './elements';
import { possessed } from './possess';
import { CAST_ID, MAX_SEATS, QUEUE_MAX, type World } from './world';

export const USED = {
  /** A heal on yourself. */
  healSelf: 1,
  /** On foot: Fire from your own hands, as a spray. */
  handFire: 2,
  /** In a defence: its close blast (a ring, or a lotus's fan), its spray, a Place, and a spray of three Fire. */
  ring: 4, spray: 8, place: 16, brute: 32,
  /** A ward, on yourself or a friend. */
  ward: 64,
} as const;

/** How many Fire runes seat i's cast holds. */
function fires(w: World, i: number): number {
  let n = 0;
  for (let k = 0; k < w.seats.castLen[i]; k++) if (w.seats.castQueue[i * QUEUE_MAX + k] === EL.fire) n++;
  return n;
}

/** Last in the step. */
export function noteUsed(w: World): void {
  const s = w.seats;
  for (const e of w.events) {
    const i = e.who;
    if (i < 0 || i >= MAX_SEATS) continue;
    if (e.kind === 'heal') { if (e.src === i) s.used[i] |= USED.healSelf; continue; }
    if (e.kind !== 'cast') continue;
    const n = fires(w, i), c = s.castId[i];
    if (specOf(w, i).shape === 'ward') s.used[i] |= USED.ward;
    if (!n) continue;
    const spray = c === CAST_ID.force && specOf(w, i).shape === 'spray';
    if (!possessed(w, i)) { if (spray) s.used[i] |= USED.handFire; }
    else if (c === CAST_ID.area || c === CAST_ID.conjure) s.used[i] |= USED.ring;
    else if (c === CAST_ID.place) s.used[i] |= USED.place;
    else if (spray) s.used[i] |= n >= 3 ? USED.spray | USED.brute : USED.spray;
  }
}
