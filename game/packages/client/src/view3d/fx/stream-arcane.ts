/**
 * The Shard stream carrying Arcane (stream-extra.ts): each shard that strikes a body bursts (SHAPES.burstRadius, at 0.4
 * of its hit). Draft stub: draws nothing yet, so the stream reads as plain Ice.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';

export class StreamArcane implements StreamExtra {
  readonly group = new THREE.Group();
  readonly after = 1;
  constructor(readonly heightAt: HeightAt) { this.group.name = 'stream.arcane'; }
  update(_t: number, _lands: readonly StreamLand[], _zaps: readonly StreamZap[], _shards: readonly StreamShard[], _lights: SpellLights | null): void { /* stub */ }
  reset(): void { /* stub */ }
  dispose(): void { /* stub */ }
}
