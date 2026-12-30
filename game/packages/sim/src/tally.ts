/**
 * Who did what to whom, told as it happens: a client that keeps statistics of a run (client run-stats.ts) sets
 * `world.tally`, and the sim calls it where runes are paid, harm and healing land, and wards hold a blow. The sim never
 * reads it: it sits outside the world's state, like the work counters, and can't touch determinism. A step played again
 * after a rewind tells it again, so whoever listens drops the ticks that were rewound.
 * why: code/2026-12-30-run-statistics
 */
import type { SpellSpec } from './compile';
import type { World } from './world';

/** What a hit carried: element counts (9 at slot `at`), and whether a spell or a conjured weapon made it. */
export interface TallyHit { els: Uint8Array; at: number; spell?: boolean; arm?: boolean }

export interface Tally {
  /** Seat paid for a spell (it may still be broken off before it goes out). */
  cast(w: World, seat: number, spec: SpellSpec): void;
  /** Runes of element `id` that seat paid on top of its last cast (a channel held on), or got back (below 0). */
  runes(w: World, seat: number, id: number, n: number): void;
  /**
   * Body `src` (-1: the world) took `amount` off body `t`, before it is taken: what is beyond its health is overkill.
   * `kind`: HIT_KIND, or BURN for a burn's tick; `by`: what it carried, when it carried elements.
   */
  harm(w: World, t: number, src: number, amount: number, kind: number, by: TallyHit | null): void;
  /** Body `src` gave body `t` `amount` of health back, no more than it lacked. `shape`: the ward or aura that gave it (else null `by` is a held weapon's or guard's). */
  heal(w: World, t: number, src: number, amount: number, by: TallyHit | null, shape?: 'ward' | 'aura'): void;
  /** Wards or stone on body `on` kept `amount` of a hit off; `by`: the seat that pays for the ward (-1: nobody). */
  held(w: World, on: number, by: number, amount: number): void;
}

/** Tally.harm's kind for a burn's tick, beside HIT_KIND's. */
export const BURN = 100;
