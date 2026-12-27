/**
 * Tiredness on the roads through the wilds. Travelling on and casting in a fight tire a wizard; casting outside a fight and
 * pacing about one place don't. From rested they get tired (runes come back a little slower), then exhausted (much slower, and
 * slower on their feet, but able to fight). Sleeping at a camp takes it away (restTired).
 *
 * The party tires at one pace: what each of them does is shared out over all, so whoever casts most isn't worn out first. What
 * is kept is each wizard's own, as they may rest unlike. A mode that has it puts newTired() on w.tired in its `state` and in its
 * `pools`; elsewhere w.tired is null and nobody tires. All of it runs inside step().
 * why: design/2026-12-26-tiredness-on-the-road
 */
import { TIRED } from './config';
import { N_EL } from './elements';
import { len } from './geom';
import type { Tired, World } from './world';

export const TIRED_STATE = { rested: 0, tired: 1, exhausted: 2 } as const;
/** u in one tick past which somebody was put elsewhere and didn't walk there. */
const PUT = 4;

/** `seats`: MAX_SEATS (world.ts imports this file, so it can't be read from there as this one loads). */
export const newTired = (seats: number): Tired => ({ k: new Float64Array(seats), at: new Float64Array(seats * 2), here: new Uint8Array(seats), fight: new Uint8Array(1), spent: new Float64Array(1) });

/** How tired seat i is, 0 to 1. */
export const tiredness = (w: World, i: number): number => (w.tired && i >= 0 && i < w.tired.k.length ? w.tired.k[i] : 0);
export function tiredState(w: World, i: number): number {
  const k = tiredness(w, i);
  return !w.tired ? TIRED_STATE.rested : k >= TIRED.exhausted ? TIRED_STATE.exhausted : k >= TIRED.from ? TIRED_STATE.tired : TIRED_STATE.rested;
}
/** What it does to seat i's rune regen and walking speed, as a multiple. */
export const tiredRegen = (w: World, i: number): number => [1, TIRED.regen, TIRED.exhaustedRegen][tiredState(w, i)];
export const tiredWalk = (w: World, i: number): number => (tiredState(w, i) === TIRED_STATE.exhausted ? TIRED.exhaustedWalk : 1);

/** A wizard puts `runes` into a cast: it tires the party while a fight is on. */
export function castTires(w: World, runes: number): void { if (w.tired?.fight[0]) w.tired.spent[0] += runes; }

/** Seat i has slept: `share` of their tiredness is gone (1 all of it, less for who kept watch). */
export function restTired(w: World, i: number, share = 1): void { if (w.tired) w.tired.k[i] *= 1 - Math.max(0, Math.min(1, share)); }
/** Makes seat i, or everybody, this tired (a start part-way along, the Tools panel). */
export function setTired(w: World, k: number, i?: number): void { w.tired?.k.fill(Math.max(0, Math.min(1, k)), i ?? 0, i === undefined ? undefined : i + 1); }

/** How tired everybody is, for the land they walk on into: a whole number each, 0 to 65535, in seat order; and that put on a world just made. */
export const tiredCarry = (w: World): number[] => Array.from(w.tired?.k ?? [], (k) => Math.round(k * 65535));
export function tiredBring(w: World, from: readonly number[]): void { w.tired?.k.forEach((_, i) => setTired(w, (from[i] ?? 0) / 65535, i)); }

/** A tick of the road; `fight`: whether one is on, for the casts until the next. Returns the u travelled in it, for each of the party on average. */
export function tickTired(w: World, fight: boolean): number {
  const t = w.tired, b = w.bodies;
  if (!t) return 0;
  let party = 0, sum = 0, before = 0, gone = 0;
  for (let i = 0; i < t.k.length; i++) {
    if (!w.seats.active[i]) { t.here[i] = 0; continue; }
    party++;
    if (t.here[i]) { sum += t.k[i]; before++; }
    // each drags a ring along the ground: only what pulls it on is travel
    const dx = b.x[i] - t.at[i * 2], dy = b.y[i] - t.at[i * 2 + 1], d = len(dx, dy), pull = d - TIRED.ring;
    if (!t.here[i] || pull > PUT) { t.at[i * 2] = b.x[i]; t.at[i * 2 + 1] = b.y[i]; } else if (pull > 0) {
      t.at[i * 2] += (dx / d) * pull; t.at[i * 2 + 1] += (dy / d) * pull;
      gone += pull;
    }
  }
  const more = party ? (gone / Math.max(1, TIRED.travel) + t.spent[0] / Math.max(1, TIRED.casts)) / party : 0;
  for (let i = 0; i < t.k.length; i++) {
    if (!w.seats.active[i]) continue;
    if (!t.here[i]) { t.here[i] = 1; if (before) t.k[i] = sum / before; } // (who joins is as tired as the others)
    const was = tiredState(w, i);
    t.k[i] = Math.min(1, t.k[i] + more);
    if (w.night && tiredState(w, i) > was && was === TIRED_STATE.tired) w.night.gift.fill(0, i * N_EL, (i + 1) * N_EL); // (the runes they attuned to are lost as they become exhausted)
  }
  t.spent[0] = 0; t.fight[0] = fight ? 1 : 0;
  return party ? gone / party : 0;
}
