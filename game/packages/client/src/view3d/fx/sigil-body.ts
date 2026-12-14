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
  const g = B.ground(x, z),
    turn = t * 0.55;
  const at = (a: number, r: number, h = 0) => polar(x, g + 0.065 + h, z, r, a);
  const surge = storm ? (1 - cycle) ** 4 : 0;
  B.ring(B.tintBuf, x, z, 0.5, 1.6, violet, 0.32 * power, violet, 0);
  for (const r of [1.24, 0.97]) {
    B.filament(
      Array.from({ length: 65 }, (_, j) => at((tau * j) / 64, r)),
      r > 1 ? 0.024 : 0.013,
      power,
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * tau) / 6;
    B.filament([at(a, 1.24), at(a + tau / 3, 1.24)], 0.014, power * 0.84);
    B.blob(B.glowBuf, ...at(a, 1.24), 0.085, lilac, power, 0.26);
    const rune = (u: number, v: number) => at(a + tau / 12 + u, 1.1 + v);
    B.filament([rune(-0.095, 0), rune(0, 0.11), rune(0.095, 0), rune(0, -0.11), rune(-0.095, 0)], 0.017, power);
    if (i % 2) continue;
    // Three points pulled from the seal. The current climbs their curved paths.
    const path = (f: number) => at(a + 0.83 * f, 1.24 - 0.15 * Math.sin(Math.PI * f), f * (1.05 + 0.22 * Math.sin(t * 3 + i)));
    const p = path(1);
    B.filament(
      Array.from({ length: 18 }, (_, j) => path(j / 17)),
      0.023,
      power,
      lilac,
      0.45 * power,
      0.009,
    );
    const gem = (u: number, v: number): V3 => [p[0] + u, p[1] + v, p[2] - v * 0.55];
    const vertices = [gem(0, 0.27), gem(0.183, 0), gem(0, -0.27), gem(-0.183, 0)];
    const facets = [pal.light, pal.mid, pal.deep, pal.mid];
    for (let j = 0; j < 4; j++) B.tri(B.glowBuf, p, vertices[j], vertices[(j + 1) % 4], facets[j], power, pal.deep, power, facets[j], power);
    B.filament([...vertices, vertices[0]], 0.018, power);
    B.blob(B.glowBuf, ...p, 0.43 + surge * 0.22, pal.mid, 0.33 * power);
    B.blob(B.glowBuf, ...p, 0.109, pal.light, power, 0.12);
    for (let j = 0; j < 9; j++) {
      const f = (t * 0.8 + hash(j + i * 33)) % 1;
      const q = path(f);
      q[0] += (hash(j) - 0.5) * 0.45;
      q[2] += (hash(j + 20) - 0.5) * 0.45;
      B.blob(B.glowBuf, ...q, 0.025 + hash(j + 9) * 0.038, pal.light, power * Math.sin(Math.PI * f), 0.55);
    }
    if (id === EL.fire) {
      const flame: RGB = [4, 1.9, 0.25];
      const tip = 0.056 * Math.sin(t * 12 + i);
      B.tri(B.glowBuf, gem(-0.081, -0.066), gem(0.072, -0.066), gem(tip, 0.18), flame, power);
      B.tri(B.glowBuf, gem(-0.081, -0.066), gem(0.072, -0.066), gem(0, -0.15), flame, power);
      B.tri(B.glowBuf, gem(-0.091, 0.065), gem(-0.081, -0.066), gem(0, -0.07), flame, power);
    }
    if (!storm) continue;
    B.ribbon(B.glowBuf, [gem(0.055, 0.19), gem(-0.064, -0.02), gem(0.055, 0.02), gem(-0.05, -0.18)], 0.031, [2, 3, 5], power);
    const seed = Math.floor(t * 14) * 137 + i * 61;
    const bolt = Array.from({ length: 15 }, (_, j) => {
      const f = j / 14,
        q = path(f),
        amp = Math.sin(Math.PI * f) * (0.33 + surge * 0.38);
      q[0] += (hash(seed + j) - 0.5) * amp;
      q[1] += (hash(seed + j + 23) - 0.5) * amp;
      return q;
    });
    B.ribbon(B.glowBuf, bolt, 0.094, [0.27, 0.18, 1], power * 0.46);
    B.ribbon(B.glowBuf, bolt, 0.023, [2, 3, 6], power, lilac, power, 0.044);
    B.ribbon(
      B.glowBuf,
      [bolt[9], bolt[7], at(a + 0.22, 1.36, 0.55), at(a + 0.34, 1.44, 0.46), at(a + 0.17, 1.53, 0.23)],
      0.024,
      lilac,
      power,
      pal.light,
      0,
      0,
    );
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
      B.filament([at(u, 0, 0.064), at(u + 0.6, 0.75, 0.064), at(u + 0.87, 0.75, 0.064)], 0.041, run * k * Math.sin(f * Math.PI), lilac, 0, 0.01);
    }
  }
}
