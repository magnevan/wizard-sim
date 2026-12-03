/**
 * The Shard stream carrying Lightning (stream-extra.ts): each shard that strikes a body sends a hop on to the nearest other
 * body within SHAPES.arcJump (the zaps). Draft stub: draws nothing yet.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';

export class StreamLightning implements StreamExtra {
  readonly group = new THREE.Group();
  readonly after = 1;
  constructor(readonly heightAt: HeightAt) { this.group.name = 'stream.lightning'; }
  update(_t: number, _lands: readonly StreamLand[], _zaps: readonly StreamZap[], _shards: readonly StreamShard[], _lights: SpellLights | null): void { /* stub */ }
  reset(): void { /* stub */ }
  dispose(): void { /* stub */ }
}
