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

/** What kept a hit off: a plain ward, one of elements, stone armour's slabs, a guard carried or raised, a guard's parry, a wall. */
export type Protection = 'ward' | 'element' | 'stone' | 'guard' | 'parry' | 'wall';

export interface Tally {
  /** Seat paid for a spell (it may still be broken off before it goes out). */
  cast(w: World, seat: number, spec: SpellSpec): void;
  /** Runes of element `id` that seat paid on top of its last cast (a channel held on), or got back (below 0). `shot`: what a turret's shot carried, which it pays for by itself. */
  runes(w: World, seat: number, id: number, n: number, shot?: TallyHit): void;
  /**
   * Body `src` (-1: the world) took `amount` off body `t`, before it is taken: what is beyond its health is overkill.
   * `kind`: HIT_KIND, or BURN for a burn's tick; `by`: what it carried (null: no elements, as the bare staff's blow).
   */
  harm(w: World, t: number, src: number, amount: number, kind: number, by: TallyHit | null): void;
  /** Body `src` gave body `t` `amount` of health back, no more than it lacked. `shape`: the ward, aura or guard that gave it (else null `by` is a conjured weapon's). */
  heal(w: World, t: number, src: number, amount: number, by: TallyHit | null, shape?: 'ward' | 'aura' | 'guard'): void;
  /** Harm already told against body `from` was put on body `to` instead (a boss whose dead take it for him); -1: on nobody, it is given back. */
  moved(w: World, from: number, to: number, amount: number): void;
  /** `amount` of a hit from body `src` (-1: unknown) was kept off body `on` (-1: a wall met it, before anybody). `by`: the seat whose protection it is (-1: nobody's). */
  held(w: World, on: number, by: number, amount: number, how: Protection, src: number): void;
}

/** Tally.harm's kind for a burn's tick, beside HIT_KIND's. */
export const BURN = 100;
