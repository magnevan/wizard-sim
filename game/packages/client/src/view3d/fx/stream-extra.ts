/**
 * The Shard stream carrying an extra element (Ice-led Force with Arcane, Lightning, Cold or Water in it): the shards keep
 * Ice's look and flight (ice-stream.ts draws them, their trail and their glitter), and the extra draws what changes where
 * each one lands, plus a small touch on the shards in flight (docs/systems/spell-look.md, For combinations;
 * docs/reference/spell-concepts/missiles/stream-extras-1.jpg).
 *
 * What the sim does (effects.ts tickMissiles, the payload's mod from compile.ts): Arcane bursts (a disc of
 * SHAPES.burstRadius at 0.4 of the shard's hit) and Lightning chains (a zap on to the nearest other body within
 * SHAPES.arcJump, at 0.4) only where a shard strikes a body; Water's push shoves the body struck; Cold only adds its
 * chill to each hit. A ground landing does nothing extra, so a look draws no area there (nobody looks hit who isn't).
 *
 * A look registers with IceStreamFx.carry(el, look) and gets its shards' landings and the chain's hops as records, and the
 * live shards each frame. It draws from them alone (a pure function of the clock and the records), so rollback is
 * ice-stream.ts's rewind of those records.
 */
import type { SpellLights } from './lights';
import type { CarriedLook } from './carried';

/** Where a shard ended. Positions are sim (x, z); h is the shard's height there, g the floor's. */
export interface StreamLand {
  tick: number; t: number; seed: number;
  x: number; h: number; z: number; g: number;
  /** Its heading when it ended (unit, sim x/z) and its speed, u/s. */
  dx: number; dz: number; speed: number;
  /** The body it struck (its index), or -1 for a shard that came down on the ground or a wall. */
  hit: number;
  /** Runes of the extra element in it (1..), and the shard's hit scale (its share of the stream's damage). */
  n: number; scale: number;
}

/** A chain hop: a struck body's zap on to the next (sim effects.ts zap), from (x, z) to (x2, z2). */
export interface StreamZap { tick: number; t: number; seed: number; x: number; z: number; x2: number; z2: number; from: number }

/** A shard in flight this frame (interpolated), for the extra's touch on it. */
export interface StreamShard { slot: number; x: number; h: number; z: number; vx: number; vz: number; age: number; seed: number; n: number }

/** An extra element's look for the Shard stream, registered with IceStreamFx.carry(). */
export interface StreamExtra extends CarriedLook {
  /** Draw at effect time t (s): the landings and hops of the last `linger` seconds, and the live shards of this extra. */
  update(t: number, lands: readonly StreamLand[], zaps: readonly StreamZap[], shards: readonly StreamShard[], lights: SpellLights | null): void;
}
