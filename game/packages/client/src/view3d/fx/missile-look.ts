/**
 * Earth's missile carrying another element (the Fireball, the Mud ball, the Frost, Lightning, Arcane and Steam boulders):
 * the carrier gives the shape (earth.ts tracks every rock: where and when it left, its size, where it ended and what it
 * went through), the carried element draws it (docs/systems/spell-look.md, For combinations). A look registers with
 * EarthFx.carry(key, look) and gets the rocks of its key each frame; until one is registered, the stand-ins draw them.
 *
 * A look draws from the records alone (a pure function of the clock and what was seen), so rollback is earth.ts's
 * rewind of those records.
 */
import * as THREE from 'three';
import { EL, PF, type SpellSpec, type World } from '@wizard-sim/sim';
import type { SpellLights } from './lights';

/** What a carried rock is made of: an EL id, or STEAM for Fire and Water together. */
export const STEAM = 100;
/** The Ice volley's look key: Earth's missile with Ice in it, three shards instead of one rock (effects.ts p.freeze). */
export const ICE_VOLLEY = 101;

/** One rock in flight or ended, as earth.ts saw it. Positions are sim (x, z); y is the flight height at the centre. */
export interface MissileRec {
  slot: number; owner: number; t0: number; x0: number; z0: number; vx: number; vz: number;
  /** Runes it carries (1..5), its radius (u), a seed, when it ended (Infinity while flying) and where. */
  n: number; r: number; seed: number; end: number; endX: number; endZ: number;
  /** Its flight's height over the floor at its centre (u). */
  y: number;
  /** Its look key (an EL id or STEAM) and the share of each element in what it carries (EL id - 1 → 0..1). */
  key: number; share: Float32Array;
  /** The outer radius of the splash it makes where it ends (sim effects.ts splash), u: rings[2]. */
  splash: number;
  /**
   * The splash's three rings (sim effects.ts splashRings), each its outer radius, u: the impact (the full hit) centred where
   * it ended; the reduced ring and the status-only ring each centred SHAPES.splashAhead of its own radius on along the flight.
   * All 0 for a rock that doesn't splash.
   */
  rings: [number, number, number];
  /** The bodies it went through without stopping (a charged rock), each when and where. */
  through: { t: number; x: number; z: number; who: number }[];
}

/** A seat charging a carried Earth Force: the rock growing at its staff. */
export interface ChargeRec { seat: number; x: number; y: number; z: number; ax: number; az: number; k: number; n: number; r: number; key: number }

/** A carried element's look for Earth's missile, registered with EarthFx.carry(). */
export interface MissileLook {
  readonly group: THREE.Object3D;
  /** Lit meshes for the world scene (EarthFx.meshes, under the light root), if the look has any. */
  readonly meshes?: THREE.Object3D;
  /** Seconds after a rock ended that it still asks to be drawn (its impact and what it leaves). */
  readonly after: number;
  /** Draw every rock of this look at effect time td (s), and every charge. */
  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void;
  /** The view's jolt at time t, if the look has heavy hits. */
  shake?(t: number): THREE.Vector3 | null;
  reset(): void;
  dispose(): void;
}

/** The look key of missile j (an Earth rock carrying something, or a shard of the Ice volley), or 0 for a plain rock or a heal-stone. */
export function rockKey(w: World, j: number): number {
  const m = w.missiles;
  if (m.type[j] !== 1 || m.flags[j] & (PF.heal | PF.coated)) return 0;
  if (m.flags[j] & PF.freeze) return ICE_VOLLEY;
  if (m.flags[j] & PF.scald) return STEAM;
  const look = m.look[j];
  return look && look !== EL.earth ? look : 0;
}

/** The look key of a spell being charged, as rockKey gives it for the rock it will throw. */
export function specKey(spec: SpellSpec): number {
  if (spec.form !== EL.earth || spec.shape !== 'missile' || spec.heal) return 0;
  if (spec.freeze) return ICE_VOLLEY;
  if (spec.scald) return STEAM;
  return spec.look && spec.look !== EL.earth ? spec.look : 0;
}
