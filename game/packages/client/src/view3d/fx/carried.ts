/**
 * What every carried look shares: one spell's shape drawn in another element's look, registered with the carrier's host
 * (EarthFx.carry: missile-look.ts MissileLook; LightningFx.carry: lightning.ts ArcLook; IceStreamFx.carry:
 * stream-extra.ts StreamExtra). The host keeps the records (rollback is its rewind) and hands each look the ones it draws.
 */
import type * as THREE from 'three';

export interface CarriedLook {
  /** In the effects scene; the host adds it. */
  readonly group: THREE.Object3D;
  /** Seconds a record is still handed to the look after it ended (its impact, landing or trail, and what it leaves). */
  readonly linger: number;
  reset(): void;
  dispose(): void;
}
