/**
 * The Shard stream carrying Cold (stream-extra.ts): each shard carries more chill into what it strikes, and nothing else
 * (no area). Draft stub: draws nothing yet, so the stream reads as plain Ice.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';

export class StreamCold implements StreamExtra {
  readonly group = new THREE.Group();
  readonly after = 1;
  constructor(readonly heightAt: HeightAt) { this.group.name = 'stream.cold'; }
  update(_t: number, _lands: readonly StreamLand[], _zaps: readonly StreamZap[], _shards: readonly StreamShard[], _lights: SpellLights | null): void { /* stub */ }
  reset(): void { /* stub */ }
  dispose(): void { /* stub */ }
}
