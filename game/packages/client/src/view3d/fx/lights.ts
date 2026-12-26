/**
 * Spell light: a fixed pool of real point lights in the world scene, handed out each frame to the brightest requests.
 * The pool never grows or shrinks (unused lights sit at intensity 0), so three never recompiles the world's materials
 * when a spell starts or stops. Effects ask with `add()` between `begin()` and `end()`; past the budget the dimmest
 * requests are dropped (a crowd of spells lights the room by its strongest few).
 *
 * Nothing else in the game's scene may bring a point light of its own (test/one-light-pool.test.ts): every lit material's
 * program is compiled for the number of lights, so one more makes all of them again, in play. The world's own things ask
 * with `glow` instead. why: code/2026-12-26-one-light-pool
 */
import * as THREE from 'three';

/** Lights in the pool: a lit one costs most within its reach and a little everywhere, so keep it small. */
export const LIGHT_BUDGET = 8;

interface Req { x: number; y: number; z: number; color: THREE.Color; intensity: number; range: number; decay: number }

/** A light at a point of the drawn scene, asked for each frame it is wanted: what the views of the world's own things (a burning cart, a lantern) light with. */
export type Glow = (at: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, range: number, decay: number) => void;

export class SpellLights {
  readonly group = new THREE.Group();
  private pool: THREE.PointLight[] = [];
  private reqs: Req[] = [];
  /** Asked by the world's things, which are drawn after the effects: lit with the next frame's. */
  private later: Req[] = [];
  /** Requests last frame, and how many of them got a light. */
  readonly stats = { asked: 0, lit: 0 };

  constructor(budget = LIGHT_BUDGET) {
    for (let i = 0; i < budget; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 1, 2);
      this.pool.push(l); this.group.add(l);
    }
  }

  begin(): void { [this.reqs, this.later] = [this.later, this.reqs]; this.later.length = 0; }

  /** A light at (x, y, z) (three's space, u) of this colour; intensity in candela (three's units), reaching `range` u. */
  add(x: number, y: number, z: number, color: THREE.ColorRepresentation, intensity: number, range: number): void {
    if (intensity > 0) this.reqs.push({ x, y, z, color: new THREE.Color(color), intensity, range, decay: 2 });
  }

  /** The same for one of the world's things, at a point of the drawn scene (`group` hangs in it, moved but not turned); it shows with the next frame. */
  readonly glow: Glow = (at, color, intensity, range, decay) => {
    if (intensity <= 0) return;
    const o = this.group.parent?.position;
    this.later.push({ x: at.x - (o?.x ?? 0), y: at.y - (o?.y ?? 0), z: at.z - (o?.z ?? 0), color: new THREE.Color(color), intensity, range, decay });
  };

  end(): void {
    const r = this.reqs.sort((a, b) => b.intensity - a.intensity);
    this.stats.asked = r.length; this.stats.lit = Math.min(r.length, this.pool.length);
    this.pool.forEach((l, i) => {
      const q = r[i];
      if (!q) { l.intensity = 0; return; }
      l.position.set(q.x, q.y, q.z); l.color.copy(q.color); l.intensity = q.intensity; l.distance = q.range; l.decay = q.decay;
    });
  }
}
