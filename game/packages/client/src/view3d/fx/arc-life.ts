/**
 * The Life arc (Life's heal held as Lightning's arc: Lightning lends Life its shape and chain): Life's look on Lightning's
 * path, beat and chain. Each bolt is every line Lightning would draw for it (`ArcHop.strands()`), in Lightning's own
 * bolt shader recoloured: a white core in a warm green-gold glow where Lightning's is violet.
 *
 * - **Pollen**: after each strike, gold motes drift up and out of the path, as the Life beam's pollen does, fading over
 *   `linger` s; more of them with more Life runes.
 * - **The extras**: Lightning is in the heal, so a share of the motes (Lightning's runes over all the runes: EXTRAS in
 *   life.ts) glow Lightning's violet instead, as the Healing spring's blades take their extras' colours.
 * - **The hit**: a warm green light on the body healed.
 *
 * A pure function of each bolt's seed and age, so rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { BoltBatch, type ArcHop, type ArcLook } from './lightning';
import { hash, type V3 } from './math';

/** The motes' life (s) and how many a bolt sheds per Life rune. */
const POLLEN = { life: 1.2, perRune: 14 };

const tint = (b: BoltBatch, r: number, g: number, bl: number): void => { ((b.mesh.material as THREE.ShaderMaterial).uniforms.uGlow.value as THREE.Vector3).set(r, g, bl); };

/** A point along a polyline at s (0..1 of its pieces). */
function along(pts: V3[], s: number): V3 {
  const f = Math.min(pts.length - 1.001, Math.max(0, s * (pts.length - 1))), i = Math.floor(f), k = f - i, p = pts[i], q = pts[i + 1];
  return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
}

export class LifeArc implements ArcLook {
  readonly group = new THREE.Group();
  readonly linger = POLLEN.life;
  /** The bolts (green-gold), Life's pollen (gold) and the extras' motes (Lightning's violet). */
  private B = new BoltBatch();
  private P = new BoltBatch();
  private X = new BoltBatch();
  private lights: SpellLights | null = null;
  constructor(readonly heightAt: HeightAt) {
    tint(this.B, 0.45, 1.35, 0.25);
    tint(this.P, 1.3, 0.95, 0.2);
    tint(this.X, 0.75, 0.45, 1.6);
    for (const [b, name] of [[this.B, 'arc.life.bolts'], [this.P, 'arc.life.pollen'], [this.X, 'arc.life.extras']] as const) { b.mesh.name = name; this.group.add(b.mesh); }
  }

  begin(_t: number, lights: SpellLights | null): void { this.lights = lights; this.B.begin(); this.P.begin(); this.X.begin(); }

  bolt(h: ArcHop): void {
    const down = h.fromStaff ? 1 : 0.75 * Math.pow(0.85, Math.max(0, h.link - 1));
    const half = (0.04 + 0.012 * Math.min(h.carry - 1, 4)) * down, all = h.strands(), main = all[0].half;
    // each strand at its share of the main channel's width, as Lightning draws them
    for (const s of all) this.B.line(s.pts, half * (s.half / main), h.k * (s.kind === 'main' ? 1 : 0.65));
    if (h.k > 0.5) this.lights?.add(h.b[0], h.b[1] + 0.3, h.b[2], 0xb8f090, 2.5 * h.k, 4);
  }

  trail(h: ArcHop): void {
    if (h.age > POLLEN.life) return;
    const pts = h.strands()[0].pts, n = Math.round(POLLEN.perRune * Math.max(1, h.carry) * (h.fromStaff ? 1 : 0.6));
    // Lightning's share of the heal's runes: those motes glow its colour
    const share = h.n / (h.n + Math.max(1, h.carry)), q = h.age / POLLEN.life;
    for (let i = 0; i < n; i++) {
      const sd = h.seed * 0.37 + i * 3.1, p = along(pts, hash(sd));
      // drifting up and out, slowing, a little sway; brightest just after the strike
      const rise = (0.25 + 0.6 * hash(sd + 1)) * (1 - Math.exp(-h.age * 2.2)), side = (hash(sd + 2) - 0.5) * 0.5 * q;
      const at: V3 = [p[0] + side + Math.sin(h.age * 3 + i) * 0.05, p[1] + rise, p[2] + (hash(sd + 3) - 0.5) * 0.5 * q];
      const i0 = (1 - q) * (1 - q) * (0.5 + 0.5 * hash(sd + 4)) * Math.min(1, h.age / 0.05 + 0.3);
      const size = 0.025 + 0.03 * hash(sd + 5);
      (hash(sd + 6) < share ? this.X : this.P).dot(at, size, i0);
    }
  }

  end(): void { this.B.end(); this.P.end(); this.X.end(); }
  reset(): void { /* stateless */ }
  dispose(): void { this.B.dispose(); this.P.dispose(); this.X.dispose(); }
}
