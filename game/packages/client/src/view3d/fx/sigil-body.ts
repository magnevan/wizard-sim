import { EL, N_EL, MAX_SEATS, hasted, type World } from '@wizard-sim/sim';
import { bodySigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Family } from './standins-notes';
import type { Pal } from './standins';
import type { Batch, RGB } from './standins-batch';

const tau = Math.PI * 2,
  violet: RGB = [0.66, 0, 1],
  lilac: RGB = [2.1, 1.05, 3];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];

/** An aura carries the leading element. Pure Sigil trails along the velocity axis. */
export class BodySigils {
  draw(
    w: World,
    B: Batch,
    t: number,
    at: (i: number) => [number, number],
    flags: Record<Family, boolean>,
    pal: (id: number) => Pal,
    lead: (a: Uint8Array, i: number) => number,
  ): void {
    const s = w.seats,
      b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i] || flags.aura || !s.aura[i]) continue;
      const [x, z] = at(i);
      const id = lead(s.auraEls, i) || EL.sigil; // Haste carries no element: Sigil's own colour
      const flicker = id === EL.arcane ? 0.68 + 0.32 * Math.sin(16 * t + 2 * Math.sin(29 * t)) : 1;
      const power = K.uKAura.v * flicker;
      if (hasted(w, i)) haste(B, x, z, b.vx[i], b.vy[i], t, power);
      else aura(B, x, z, t, power, pal(id), id, !!s.auraEls[i * N_EL + EL.lightning - 1], (s.aura[i] % 30) / 30);
    }
  }
}

function aura(B: Batch, x: number, z: number, t: number, power: number, pal: Pal, id: number, storm: boolean, cycle: number) {
  const g = B.ground(x, z);
  // The sim counts down to zero, then wraps to 29 on the next tick.
  const surge = storm ? (cycle || 1) ** 5 : 0;
  const water = id === EL.water;
  const earth = id === EL.earth;
  const fire = id === EL.fire;
  const frost = id === EL.cold || id === EL.ice;
  const hot: RGB = storm ? [1.5, 2.6, 5] : fire ? [3, 1.2, 0.09] : pal.light;
  const dye: RGB = storm ? [0.1, 0.17, 1] : pal.mid;
  const k = power * (0.89 + 0.11 * Math.cos(tau * cycle) + surge * 0.32);
  B.ring(B.tintBuf, x, z, 0, 1.48, pal.deep, 0.78 * k, dye, 0);
  B.blob(B.glowBuf, x, g + 0.4, z, 1.38, dye, 0.48 * k);

  // Overlapping folds rise from the hem. The short ones in front leave the
  // face clear; each crest travels up its own fold, never around the caster.
  for (let i = 0; i < 17; i++) {
    const a = (tau * i) / 17;
    const phase = t * (fire ? 1.68 : earth ? 0.66 : water ? 1.13 : 0.82) + hash(i + 18);
    const f = phase % 1;
    const strength = k * Math.sin(Math.PI * f);
    const height = (0.8 + hash(i + 47) * 1.36) * (1 - 0.54 * Math.max(0, Math.sin(a)));
    const path = (u: number) => {
      const v = u + (water ? 0.21 : 0.45) * f;
      if (water) {
        const crest = Math.sin(2.42 * v);
        return polar(x, g + 0.06 + height * crest * 0.78, z, 0.38 + v * 0.78, a + 0.23 * crest);
      }
      if (earth) return polar(x, g + 0.06 + height * v * 0.56, z, 0.47 + v * 0.63, a + 0.08 * v);
      const wave = Math.sin(7 * v - phase * tau + i);
      const radius = 0.38 + 0.42 * Math.sin(v * 2.5) + v * (0.21 + (fire ? 0.26 : 0.17) * wave);
      return polar(x, g + 0.06 + v * height, z, radius, a + 0.36 * v + (frost ? 0.08 : 0.23) * wave);
    };
    const fold = Array.from({ length: 14 }, (_, j) => path(j / 13));
    B.ribbon(B.veilBuf, fold, earth ? 1.28 : 0.98, pal.deep, 0.71 * strength, dye, 0, 0.01);
    B.ribbon(B.veilBuf, fold, 0.6, dye, 0.86 * strength, dye, 0, 0.02);
    B.ribbon(B.veilBuf, fold, earth ? 0.19 : 0.135, earth ? [2.4, 1.1, 0.24] : hot, strength, dye, 0.32 * strength, 0.002);
    const p = path(1);
    B.blob(B.glowBuf, ...p, 0.032, hot, strength, 0.46);
    if (water) {
      const drop = path(0.25 + 0.81 * f);
      const r = 0.029 + 0.046 * hash(i);
      B.ribbon(B.veilBuf, [drop, path(0.16 + 0.81 * f)], r * 1.9, [0.36, 1.5, 2.6], strength, dye, 0, 0.01);
      B.blob(B.tintBuf, ...drop, r, pal.deep, strength, 0.74);
      B.blob(B.glowBuf, drop[0] - r * 0.24, drop[1] + r * 0.45, drop[2], r * 0.59, [2, 3, 4], strength, 0.45);
    }
    if (earth) {
      // Dust and grit kick up in a low arc outside the hem.
      const grit = polar(x, g + 0.06 + height * f * (1 - f) * 1.6, z, 0.68 + f * 0.81, a);
      B.blob(B.tintBuf, ...grit, 0.38, pal.light, strength * 0.66);
      B.ball(...grit, 0.092 * strength, pal.light, true, [1, 0], 1.32, i + f * 5);
    }
    if (fire) {
      const ember = path(0.42 + f);
      B.ribbon(B.veilBuf, [ember, path(0.24 + f)], 0.084, hot, strength, dye, 0, 0.009);
      B.blob(B.glowBuf, ...ember, 0.105, dye, strength);
      B.blob(B.glowBuf, ...ember, 0.032, [4, 2, 0.42], strength, 0.5);
    }
    if (frost || id === EL.life) {
      const axes = frost ? 3 : 2;
      B.blob(B.glowBuf, ...p, 0.16, dye, 0.8 * strength);
      for (let j = 0; j < axes; j++) {
        const angle = (j * Math.PI) / axes + (frost ? i + f : 0);
        const dx = (frost ? 0.132 : 0.15) * Math.cos(angle),
          dy = (frost ? 0.132 : 0.15) * Math.sin(angle);
        const arm = (s: number): V3 => [p[0] + s * dx, p[1] + s * dy, p[2] - s * dy * 0.7];
        B.ribbon(B.veilBuf, [arm(-1), arm(1)], frost ? 0.061 : 0.101, hot, strength);
      }
    }
    if (!storm || i % 4) continue;
    const flash = strength * (0.46 + 1.4 * surge);
    const root: V3 = [x, g + 1.24, z];
    const seed = Math.floor(t * 13 + i * 0.32) * 131 + i;
    const arc = fold.slice(2, 10).map(([px, h, pz], j): V3 => [px + 0.33 * (hash(seed + j) - 0.5), h, pz + 0.29 * (hash(seed + 41 + j) - 0.5)]);
    arc.push(root);
    B.ribbon(B.veilBuf, arc, 0.42, dye, flash, dye, flash, 0.14);
    B.ribbon(B.veilBuf, arc, 0.084, hot, flash, hot, flash, 0.023);
    B.ribbon(B.glowBuf, [arc[4], arc[5], path(0.66), path(0.9)], 0.031, hot, flash, dye, 0, 0.004);
  }
}

function haste(B: Batch, x: number, z: number, vx: number, vz: number, t: number, k: number) {
  const speed = Math.hypot(vx, vz);
  const run = Math.min(speed / 5, 1);
  const c = speed ? vx / speed : 1, s = speed ? vz / speed : 0;
  const g = B.ground(x, z);
  const at = (back: number, out: number, h: number): V3 =>
    [x - c * back - s * out, g + h, z - s * back + c * out];
  const pulse = 0.8 + 0.2 * Math.sin(t * 17);
  B.blob(B.glowBuf, x, g + 0.28, z, 0.94, violet, pulse * k);

  // Smear the hem, shoulders and brim at different lengths. Each glint
  // travels backwards through the wash, even when the camera follows.
  for (let i = 0; i < 24; i++) {
    const band = i % 3;
    const side = i % 2 ? -1 : 1;
    const h = [0.23, 1.07, 1.91][band] + 0.45 * (hash(i + 8) - 0.5);
    const out = side * (0.23 + 0.36 * hash(i + 72));
    const length = run * (4.5 - band * 0.92) * (0.69 + 0.31 * hash(i + 13) + 0.19 * Math.sin(t * 13 + i));
    const p = (u: number) => at(
      0.14 * run + u * (length + 0.52),
      out * (1 + 0.32 * u),
      h + u * (0.14 * Math.sin(9 * t + i - 5 * u) - 0.14 * band),
    );
    const line = [p(0), p(0.25), p(0.5), p(0.75), p(1)];
    B.ribbon(B.tintBuf, line, 0.36, violet, 0.23 * k * run, violet, 0, 0.01);
    B.ribbon(B.veilBuf, line, 0.83, violet, 0.62 * k * pulse, violet, 0, 0.04);
    const f = (t * 2.9 + hash(i + 31)) % 1;
    B.blob(B.glowBuf, ...p(f), 0.063, lilac, k * Math.sin(f * Math.PI));
    B.ribbon(B.glowBuf, [p(f), p(f + 0.33)], 0.077, lilac, k * Math.sin(f * Math.PI), violet, 0, 0.006);
  }
}
