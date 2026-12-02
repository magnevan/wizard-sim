/**
 * The Flame arc (Lightning's held arc carrying Fire): Fire's look on Lightning's path, beat and chain (the second element
 * dominates). Concept: docs/reference/spell-concepts/arcs/arc-flame-1.jpg, pick 2 with its bottom row. A stub: draws nothing yet.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ArcHop, ArcLook } from './lightning';

export class FlameArc implements ArcLook {
  readonly group = new THREE.Group();
  readonly trailLife = 1.5;
  constructor(readonly heightAt: HeightAt) {}
  begin(_t: number, _lights: SpellLights | null): void {}
  bolt(_h: ArcHop): void {}
  trail(_h: ArcHop): void {}
  end(): void {}
  reset(): void {}
  dispose(): void {}
}
