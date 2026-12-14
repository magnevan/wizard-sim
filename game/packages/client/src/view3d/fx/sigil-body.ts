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

/** An aura carries the leading element. Pure Sigil folds into swept wings. */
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
  const surge = storm ? (1 - cycle) ** 4 : 0;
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
    const phase = t * (fire ? 1.5 : 0.82) + hash(i + 18);
    const f = phase % 1;
    const strength = k * Math.sin(Math.PI * f);
    const height = (0.8 + hash(i + 47) * 1.36) * (1 - 0.54 * Math.max(0, Math.sin(a)));
    const path = (u: number) => {
      const v = u + 0.45 * f;
      const wave = Math.sin(7 * v - phase * tau + i);
      const radius = 0.38 + 0.42 * Math.sin(v * 2.5) + v * (0.21 + 0.17 * wave);
      return polar(x, g + 0.06 + v * height, z, radius, a + 0.36 * v + 0.23 * wave);
    };
    const fold = Array.from({ length: 14 }, (_, j) => path(j / 13));
    B.ribbon(B.veilBuf, fold, 0.98, pal.deep, 0.71 * strength, dye, 0, 0.01);
    B.ribbon(B.veilBuf, fold, 0.6, dye, 0.86 * strength, dye, 0, 0.02);
    B.ribbon(B.veilBuf, fold, 0.135, hot, strength, dye, 0.32 * strength, 0.002);
    const p = path(1);
    B.blob(B.glowBuf, ...p, 0.032, hot, strength, 0.46);
    if (fire) {
      const ember = path(0.42 + f);
      B.blob(B.glowBuf, ...ember, 0.105, dye, strength);
      B.blob(B.glowBuf, ...ember, 0.032, [4, 2, 0.42], strength, 0.5);
    }
    if (frost || id === EL.life) {
      const axes = frost ? 3 : 2;
      B.blob(B.glowBuf, ...p, 0.16, dye, 0.8 * strength);
      for (let j = 0; j < axes; j++) {
        const angle = (j * Math.PI) / axes + (frost ? i + f : 0);
        const dx = 0.094 * Math.cos(angle),
          dy = 0.094 * Math.sin(angle);
        const arm = (s: number): V3 => [p[0] + s * dx, p[1] + s * dy, p[2] - s * dy * 0.7];
        B.ribbon(B.veilBuf, [arm(-1), arm(1)], frost ? 0.055 : 0.087, hot, strength);
      }
    }
    if (!storm || i % 3) continue;
    const seed = Math.floor(t * 13 + i * 0.32) * 131 + i;
    const arc = fold.map(([px, h, pz], j): V3 => [px + 0.33 * (hash(seed + j) - 0.5), h, pz + 0.29 * (hash(seed + 41 + j) - 0.5)]);
    B.ribbon(B.veilBuf, arc, 0.32, dye, strength, dye, 0, 0.05);
    B.ribbon(B.veilBuf, arc, 0.11, hot, strength, hot, strength, 0.007);
    B.ribbon(B.glowBuf, [arc[6], arc[8], path(0.56), path(0.81)], 0.021, hot, strength, dye, 0, 0.004);
  }
}

function haste(B: Batch, x: number, z: number, vx: number, vz: number, t: number, k: number) {
  const speed = Math.hypot(vx, vz),
    run = Math.min(speed / 5, 1);
  const c = speed ? vx / speed : 1,
    s = speed ? vz / speed : 0;
  const g = B.ground(x, z);
  for (const side of [-1, 1]) {
    const at = (back: number, out: number, h: number): V3 => [x - c * back - s * out * side, g + h, z - s * back + c * out * side];
    // Swept pinions fold against the ankles while stationary.
    for (let i = 0; i < 4; i++) {
      const length = (0.82 + run * 2.56) * (1 - i * 0.18);
      const edge = (f: number, lower: number) =>
        at(
          -0.36 + length * f,
          0.38 + f * (0.66 - i * 0.09) + 0.18 * Math.sin(f * 4),
          0.22 +
            (1.38 - i * 0.4) * Math.sin(f * 2) +
            f * 0.15 * Math.sin(t * 10 - f * 6) +
            0.02 * i * (1 - f) -
            lower * 0.23 * Math.sin(Math.PI * f),
        );
      const spine = Array.from({ length: 17 }, (_, j) => edge(j / 16, 0));
      for (let j = 0; j < 16; j++)
        B.quad(
          B.tintBuf,
          spine[j],
          edge(j / 16, 1),
          edge((j + 1) / 16, 1),
          spine[j + 1],
          violet,
          k * 0.59 * (1 - j / 16),
          violet,
          k * 0.59 * (1 - (j + 1) / 16),
        );
      B.filament(spine, 0.049, k, lilac, 0.12 * k, 0.006);
      B.filament(
        spine.map((_, j) => edge(j / 16, 1)),
        0.022,
        k * 0.85,
        lilac,
        0,
        0.006,
      );
      const f = (t * 2 + i * 0.24) % 1;
      B.blob(B.glowBuf, ...edge(f, 0), 0.091, lilac, k * Math.sin(Math.PI * f));
    }
    for (let j = 0; j < 16; j++) {
      const f = (t * 1.77 + hash(j)) % 1,
        a = run * k * Math.sin(Math.PI * f);
      const p = (u: number) => at(0.3 + u * 3.3, 0.46 + hash(j + 32) * f, 0.09 + hash(j + 5) * f);
      B.ribbon(B.glowBuf, [p(f), p(f + 0.067)], 0.043, lilac, a, violet, 0, 0.005);
    }
    for (let j = 0; j < 3; j++) {
      const f = (t * 1.8 + j / 3) % 1,
        u = 0.52 + f * run * 2.5;
      B.filament(
        [at(u, 0, 0.064), at(u + 0.6, 0.75, 0.064), at(u + 0.87, 0.75, 0.064)],
        0.041,
        run * k * Math.sin(f * Math.PI),
        lilac,
        0,
        0.01,
      );
    }
  }
}
