/**
 * The Arcane blast's fuse (Arcane, Place: the sim's ZONE.blast, SHAPES.delayedBlast): a magenta sigil drawn on the
 * ground where it will go off, charging for the fuse: an outer ring of glyph ticks turning one way, an inner ring
 * turning the other, and the disc between them filling with light from the rim inward to the moment it goes off (then
 * the Arcane wave, fire-wave.ts in Arcane's colours, is the blast itself).
 *
 * One decal over every charging Arcane blast; its inputs are the sim's zones (the fuse's ticks left), so frozen frames
 * and rewinds draw the same.
 */
import * as THREE from 'three';
import { EL, MAX_ZONES, SHAPES, T, ZONE, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { geyserExtra } from './geyser';
import type { SpellLights } from './lights';

const MAX = 8;

/**
 * One sigil's cover (0..1) at offset d from its middle: radius R, charge k (0..1), clock in s. Also drawn on an Arcane
 * geyser's bulging paving (earth-ground.ts), which hides the floor under it.
 */
export const SIGIL_GLSL = /* glsl */ `
float sigilCover(vec2 d, float R, float k, float clock) {
  float r = length(d) / R, th = atan(d.y, d.x);
  if (r > 1.15) return 0.0;
  float aa = 0.02;
  // the outer ring and its glyph ticks, turning; the inner ring turning back
  float ring1 = smoothstep(aa, 0.0, abs(r - 0.96) - 0.015);
  float ticks = step(0.5, fract((th + clock * 1.2) * 24.0 / 6.2831853)) * smoothstep(aa, 0.0, abs(r - 0.88) - 0.035);
  float ring2 = smoothstep(aa, 0.0, abs(r - 0.62) - 0.012);
  float glyph = step(0.72, fract((th - clock * 1.8) * 8.0 / 6.2831853)) * smoothstep(aa, 0.0, abs(r - 0.7) - 0.05);
  // the fill: light from the rim inward as it charges
  float fill = smoothstep(1.0 - k * 1.05, 1.0 - k * 1.05 + 0.12, r) * (1.0 - smoothstep(0.98, 1.02, r));
  float lines = (ring1 + ticks * 0.8 + ring2 + glyph * 0.8) * smoothstep(0.0, 0.15, k);
  return min(0.95, min(lines, 1.0) * 0.85 + fill * 0.25 * k);
}`;

const SIGIL = /* glsl */ `
uniform vec4 uB[${MAX}];   // x, z (sim y), radius, charge 0..1
uniform float uN, uClock;
${SIGIL_GLSL}
vec4 decal(vec3 wp) {
  vec4 o = vec4(0.0);
  for (int i = 0; i < ${MAX}; i++) {
    if (float(i) >= uN) break;
    vec4 B = uB[i];
    float cov = sigilCover(wp.xz - B.xy, B.z, B.w, uClock);
    // covering magenta, as the shockwave's circle (arcane-nova.ts): light added over the pale stone washed to pink
    o.rgb += vec3(0.95, 0.06, 0.85) * (1.0 + 0.5 * B.w) * cov;
    o.a += cov;
  }
  return vec4(o.rgb, min(o.a, 0.9));
}`;

export class ZoneSigils {
  readonly group = new THREE.Group();
  private readonly B = Array.from({ length: MAX }, () => new THREE.Vector4());
  private readonly U = { uB: { value: this.B }, uN: { value: 0 }, uClock: { value: 0 } };
  private readonly decal: GroundDecal;

  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: SIGIL, uniforms: this.U, order: -1 }, heightAt);
    this.decal.mesh.name = 'sigil.blast';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.decal.mesh);
    this.group.name = 'sigil';
  }

  /**
   * Is zone k an Arcane blast on its fuse (whatever it carries: its extra bursts out as it goes off, geyser.ts), or an
   * Arcane geyser (its fuse the same, under Earth's bulge)?
   */
  static isArcaneBlast(w: World, k: number): boolean {
    const ty = w.zones.type[k];
    return ty === ZONE.blast || (ty === ZONE.geyser && geyserExtra(w, k) === EL.arcane);
  }

  update(w: World, t: number, heightAt: HeightAt, lights: SpellLights | null): void {
    const z = w.zones, fuse = Math.max(1, T(SHAPES.delayedBlast));
    let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < MAX_ZONES && n < MAX; k++) {
      if (!ZoneSigils.isArcaneBlast(w, k)) continue;
      const x = z.x[k], y = z.y[k], r = z.r[k], charge = 1 - z.timer[k] / fuse;
      this.B[n].set(x, y, r, charge);
      x0 = Math.min(x0, x - r - 0.5); x1 = Math.max(x1, x + r + 0.5); z0 = Math.min(z0, y - r - 0.5); z1 = Math.max(z1, y + r + 0.5);
      if (lights) lights.add(x, heightAt(x, y) + 0.5, y, 0xe070ff, 1.5 * charge, r + 1.5);
      n++;
    }
    this.U.uN.value = n; this.U.uClock.value = t;
    this.group.visible = n > 0;
    if (n) { this.decal.heightAt = heightAt; this.decal.cover({ x0, z0, x1, z1 }); }
  }

  dispose(): void { this.decal.dispose(); }
}
