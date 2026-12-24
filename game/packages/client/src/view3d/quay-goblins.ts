/**
 * What the goblins that keep to their places on the frozen quay are at (sim harbor.ts quayDoes): they walk up and down
 * hunched against the cold, stop to stamp their feet and look about, one pries at the fishers' crates, and whoever has seen
 * a wizard hops and shakes both fists at them. A gust bends them all. Read from the world, so a rollback needs nothing undone.
 */
import { QUAY_DOES, gustFront, gustTell, quayDoes, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** Hunched: how far bent (radians), the arms' share, how low and how close they are held. */
const HUNCH = { stoop: 0.42, arms: 0.85, low: -0.15, close: 0.12 } as const;
/** How fast one stamps (radians/s) and how high, u; how far it looks to each side (radians). */
const STAMP = { beat: 9, high: 0.09 } as const, LOOKS = 0.8;
/** How fast one hops at a wizard (radians/s), how high (u), and how high its fists go (radians). */
const JEER = { beat: 6.5, high: 0.36, fists: 1.15 } as const;
/** Radians a gust bends them more. */
const GUST = 0.45;

export function quayBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  const does = quayDoes(w, i);
  if (does === undefined) return null;
  const now = (w.clock[0] + alpha) / 60 + i * 1.37, fx: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0 }, blown = gustFront(w) ? 1 : gustTell(w);
  const shiver = 0.03 * Math.sin(now * 38);
  if (does === QUAY_DOES.jeers) {
    // three hops, and a breather
    const u = now % 2.4, up = u < (3 * Math.PI) / JEER.beat ? Math.abs(Math.sin(u * JEER.beat)) : 0;
    return { ...fx, lift: JEER.high * up, stoop: 0.12 + GUST * blown, reach: [0.9, 0.9, JEER.fists + 0.35 * Math.sin(now * 13), 0.7] };
  }
  if (does === QUAY_DOES.pries) {
    const heave = Math.max(0, Math.sin(now * 2.6)) ** 2;   // both hands under the lid, and back with it
    return { ...fx, lean: 0, stoop: 0.95 - 0.4 * heave + shiver, reach: [1, 1, -0.55 + 0.5 * heave, 0.25] };
  }
  const waits = does === QUAY_DOES.waits;
  return {
    ...fx, lift: waits ? STAMP.high * Math.max(0, Math.sin(now * STAMP.beat)) : 0, stoop: HUNCH.stoop + GUST * blown + shiver,
    reach: [HUNCH.arms, HUNCH.arms, HUNCH.low, HUNCH.close], glance: waits ? LOOKS * Math.sin(now * 1.9) : 0,
  };
}
