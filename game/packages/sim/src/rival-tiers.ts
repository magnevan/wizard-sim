/**
 * How good each kind of enemy wizard is (rivals.ts plays him): the same runes, Concentration and Bindings as you, and less of each, a slower hand and a slower eye.
 * why: design/2027-01-02-enemy-wizards-cast-as-you-do
 */
import type { Foe } from './challenges';
import { EL, KEYED_EL } from './elements';

export interface RivalTier {
  /** Times an enemy wizard's health (archetypes.ts). */
  readonly health: number;
  /** Runes of each element, Shield's in CASTING.concPerRune of Concentration and Sigil's in Bindings, as world.ts runesOf has them. */
  readonly pools: readonly number[];
  /** Runes a second, shared among his pools as yours are. */
  readonly regen: number;
  /** How much of what a wizard's spell does his do. */
  readonly harm: number;
  /** Times your walk. */
  readonly pace: number;
  /** Runes he queues a second, s a big spell waits at his staff before it goes, and s he rests after one. */
  readonly types: number;
  readonly holds: number;
  readonly rests: number;
  /** s he sees everything late, degrees he aims beside you, and turns a second he can follow you with a spell he keeps up. */
  readonly late: number;
  /** How much of the way you went meanwhile he adds by guess, if you walk on as you did: turn about, and he aims past you. */
  readonly leads: number;
  readonly off: number;
  readonly turns: number;
  /** How often he takes the second-best spell he can think of. */
  readonly slips: number;
  /** The most runes in one of his spells, besides Shield and Sigil. */
  readonly most: number;
  /** How often in a fight he heals himself. */
  readonly mends: number;
  /** He sees the runes that wait at your staff, and wards himself against them before they fly. */
  readonly reads: boolean;
}

/** One rune of each of these, and so much Concentration and so many Bindings. */
function pools(conc: number, binds: number, ...els: number[]): number[] {
  const out = new Array<number>(KEYED_EL).fill(0);
  for (const e of els) out[e - 1] = 1;
  out[EL.shield - 1] = conc; out[EL.sigil - 1] = binds;
  return out;
}

const { water, life, cold, lightning, arcane, fire, earth } = EL;
export const RIVAL: readonly RivalTier[] = [
  { health: 0.6, pools: pools(2, 0, fire, water, lightning, cold), regen: 0.3, harm: 0.6, pace: 0.68, types: 2.5, holds: 0.6, rests: 1.2, late: 0.5, leads: 0.5, off: 8, turns: 0.18, slips: 0.35, most: 1, mends: 0, reads: false },
  { health: 1.25, pools: pools(3, 1, fire, water, lightning, cold, life, arcane, earth), regen: 0.45, harm: 0.55, pace: 0.72, types: 4, holds: 0.5, rests: 0.9, late: 0.35, leads: 0.85, off: 4, turns: 0.27, slips: 0.2, most: 2, mends: 1, reads: false },
  { health: 1.2, pools: pools(3.5, 2, fire, water, lightning, cold, life, arcane, earth), regen: 0.55, harm: 0.65, pace: 0.82, types: 5.5, holds: 0.4, rests: 0.55, late: 0.25, leads: 1, off: 2, turns: 0.38, slips: 0.1, most: 3, mends: 2, reads: true },
];
/** Which of them a fight's enemy is, by the name players use. */
export const RIVAL_TIER: Readonly<Partial<Record<Foe, number>>> = { apprentice: 0, wizard: 1, 'master wizard': 2 };

/** s an enemy wizard sees late at the most, in ticks: how far back `px` and `py` go. */
export const LATEST = 32;
/** Per seat, what the enemy wizard in it is about (rivals.ts); `px` and `py` are where every seat's body was of late, and `lock` the ticks until any of them may freeze somebody again. */
export interface Rivals {
  tier: Uint8Array;
  /** What he does (rivals.ts DOES), for how many ticks; which play (+1), and how many of its runes are queued. */
  does: Uint8Array; t: Int32Array; play: Uint8Array; queued: Uint8Array;
  /** The play before (+1), and the one before that. */
  last: Uint8Array; before: Uint8Array;
  /** The way he points and how far off it, turns; and the spot he aims at, for a spell that lands on the ground. */
  face: Float64Array; off: Float64Array; x: Float64Array; y: Float64Array;
  /** Which way round you he walks, and ticks until he turns about. */
  way: Int8Array; wayT: Int32Array;
  /** Ticks something has been about to hit him. */
  alarm: Int32Array;
  mends: Uint8Array;
  /** n x 2: the elements of the ward he has picked. */
  wards: Uint8Array;
  /** What you have been using against him, by element, fading. */
  seen: Float64Array;
  px: Float64Array; py: Float64Array; lock: Int32Array;
}
