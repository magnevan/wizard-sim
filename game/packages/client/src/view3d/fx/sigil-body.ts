import { BODY, DT, STRUCT, EL, N_EL, MAX_SEATS, hasted, type World } from '@wizard-sim/sim';
import { bodySigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Family } from './standins-notes';
import type { Pal } from './standins';
import type { Batch, RGB } from './standins-batch';

const tau = Math.PI * 2,
  violet: RGB = [0.51, 0.31, 0.75],
  lilac: RGB = [1.45, 1.15, 1.9];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];

const walk = BODY.walkSpeed * STRUCT.hasteMult;
const tail = 36, smooth = 6, capacity = 180 + tail + smooth;

// Replay overwrites each predicted tick, including ticks without Haste.
// A path only reads back from the current clock, so future slots are inert.
export class HasteTrail {
  private readonly samples = new Float32Array(capacity * 2);

  record(tick: number, vx: number, vz: number) {
    const j = (tick % capacity) * 2;
    const scale = 1 / Math.max(walk, Math.hypot(vx, vz));
    this.samples[j] = vx * scale;
    this.samples[j + 1] = vz * scale;
  }

  path(tick: number) {
    let x = 0, z = 0;
    return Array.from({ length: tail + 1 }, (_, age) => {
      // Average vectors without renormalising. Opposing steps cancel
      // through a reversal, drawing the two sides in before they part.
      let dx = 0, dz = 0;
      for (let k = 0; k < smooth && age + k <= tick; k++) {
        const j = ((tick - age - k) % capacity) * 2;
        dx += this.samples[j] / smooth;
        dz += this.samples[j + 1] / smooth;
      }
      const point = { x, z, dx, dz };
      x -= dx * walk * DT;
      z -= dz * walk * DT;
      return point;
    });
  }
}

export class BodySigils {
  private readonly trails: HasteTrail[] = [];

  reset() { this.trails.length = 0; }

  afterStep(w: World) {
    const b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (w.seats.active[i] && b.kind[i] && hasted(w, i)) {
        (this.trails[i] ??= new HasteTrail()).record(w.clock[0], b.vx[i], b.vy[i]);
      } else this.trails[i]?.record(w.clock[0], 0, 0);
    }
  }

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
      if (hasted(w, i)) haste(B, x, z, this.trails[i]?.path(w.clock[0]), t, power);
      else {
        const elements: number[] = [EL.fire, EL.life, EL.cold, EL.ice, EL.water, EL.earth, EL.lightning]
          .filter(e => s.auraEls[i * N_EL + e - 1]);
        if (!elements.length) elements.push(id);
        const cycle = (s.aura[i] % 30) / 30;
        const reach = elements.find(e => e === EL.fire || e === EL.cold || e === EL.ice || e === EL.water || e === EL.lightning);
        if (reach) {
          const r = STRUCT.auraRadius, color = pal(reach).mid;
          const alpha = power * (0.27 + 0.09 * Math.cos(tau * cycle));
          B.ring(B.tintBuf, x, z, r - 0.25, r, color, 0, color, alpha * 0.55);
          B.circle(B.tintBuf, x, z, r, 0.042, color, alpha);
        }
        for (const e of elements) aura(B, x, z, t, power / Math.sqrt(elements.length), pal(e), e, cycle);
      }
    }
  }
}

function aura(B: Batch, x: number, z: number, t: number, power: number, pal: Pal, id: number, cycle: number) {
  const g = B.ground(x, z);
  const k = power * (0.94 + 0.06 * Math.cos(tau * cycle));
  B.ring(B.tintBuf, x, z, 0, 1.48, pal.deep, 0.78 * k, pal.mid, 0);
  B.blob(B.glowBuf, x, g + 0.4, z, 1.38, pal.mid, 0.42 * k);

  if (id === EL.earth) return tremor(B, x, g, z, t, k, pal);
  if (id === EL.lightning) return crackle(B, x, g, z, t, k, cycle);
  if (id === EL.cold || id === EL.ice || id === EL.water) return vapour(B, x, g, z, t, k, pal, id !== EL.water);

  const fire = id === EL.fire;
  const hot: RGB = fire ? [3, 1.2, 0.09] : pal.light;
  for (let i = 0; i < 19; i++) {
    // Each emission grows from the hem, then its foot catches up to its tip.
    const phase = t * (fire ? 1.42 : 0.77) * (0.72 + 0.56 * hash(i + 19)) + hash(i + 71);
    const f = phase % 1, seed = i + 97 * Math.floor(phase);
    const a = tau * (i + hash(seed)) / 19;
    const height = (0.94 + hash(seed + 47) * 1.58) * (1 - 0.54 * Math.max(0, Math.sin(a)));
    const foot = f ** 3, tip = 1.25 * (1 - (1 - f) ** 3) + 0.25 * f;
    const path = (v: number) => {
      const wave = Math.sin(7 * v - 7.3 * t + seed + 0.65 * Math.sin(11 * t + i));
      const radius = 0.38 + 0.42 * Math.sin(v * 2.5) + v * (0.21 + (fire ? 0.26 : 0.17) * wave);
      return polar(x, g + 0.06 + v * height, z, radius, a + 0.36 * v + 0.23 * wave);
    };
    const fold = Array.from({ length: 14 }, (_, j) => path(foot + (tip - foot) * j / 13));
    const width = Math.sin(Math.PI * f) ** 0.6;
    const strength = k * Math.min(1, f * 6, (1 - f) * 6);
    B.ribbon(B.veilBuf, fold, 1.05 * width, pal.deep, 0.71 * strength, pal.mid, 0, 0.01);
    B.ribbon(B.veilBuf, fold, 0.64 * width, pal.mid, 0.86 * strength, pal.mid, 0, 0.02);
    B.ribbon(B.veilBuf, fold, 0.15 * width, hot, strength, pal.mid, 0.32 * strength, 0.002);
    const p = path(tip);
    const glint = k * Math.sin(Math.PI * f);
    if (fire) {
      const ember = path(tip + f * 0.25);
      B.ribbon(B.veilBuf, [ember, path(tip + f * 0.25 - 0.14)], 0.075, hot, glint, pal.mid, 0, 0.009);
      B.blob(B.glowBuf, ...ember, 0.105, pal.mid, glint);
      B.blob(B.glowBuf, ...ember, 0.032, [4, 2, 0.42], glint, 0.5);
    } else if (id === EL.life) {
      B.blob(B.glowBuf, ...p, 0.16, pal.mid, 0.8 * glint);
      for (const [dx, dy] of [[0.15, 0], [0, 0.15]]) {
        const arm = (s: number): V3 => [p[0] + s * dx, p[1] + s * dy, p[2] - s * dy * 0.7];
        B.ribbon(B.veilBuf, [arm(-1), arm(1)], 0.101, hot, glint);
      }
    }
  }
}

function tremor(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal) {
  // Successive shocks travel through the stones from the feet outwards.
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4, r = 0.64 + 0.63 * hash(i);
    const phase = 3.8 * t - r * 0.79 + 0.14 * Math.sin(11 * t + i);
    const f = phase - Math.floor(phase);
    const lift = 4 * f * (1 - f) * (0.09 + 0.29 * hash(i + 37));
    const size = 0.06 + 0.12 * hash(i + 81);
    const [px,, pz] = polar(x, g, z, r + 0.24 * lift, a);
    const floor = B.ground(px, pz);
    B.ring(B.tintBuf, px, pz, 0, size * 1.8, pal.deep, 0.85 * k, pal.deep, 0);
    B.ball(px, floor + size * 0.65 + lift, pz, size * k, i % 3 ? pal.mid : pal.deep, true,
      [Math.cos(a), Math.sin(a)], 1.38, i + lift * 2);
    const dust = (t * 1.92 + hash(i + 52)) % 1;
    const p = polar(x, floor + 0.08 + 0.34 * dust, z, r + dust * 0.51, a);
    B.blob(B.tintBuf, ...p, 0.23 + 0.39 * dust, [0.85, 0.56, 0.27], k * 0.57 * Math.sin(Math.PI * dust));
    const wave = (t * 3.8) % 1;
    B.ring(B.tintBuf, x, z, 0.49 + wave, 0.62 + wave, pal.deep, 0, pal.deep,
      k * Math.sin(Math.PI * wave) * 0.66, a, a + 0.16);
  }}

function crackle(B: Batch, x: number, g: number, z: number, t: number, k: number, cycle: number) {
  const blue: RGB = [0.09, 0.18, 1], white: RGB = [1.7, 2.6, 5];
  const surge = (cycle || 1) ** 5;
  for (let i = 0; i < 5; i++) {
    const phase = t * (7 + hash(i) * 4) + hash(i + 8);
    const seed = Math.floor(phase) * 127 + i * 19;
    const flash = k * (0.25 + 0.85 * (1 - phase % 1) ** 2 + surge * 0.47);
    const a = i * tau / 5 + hash(seed) * 0.92;
    const height = (1.24 + hash(seed + 1)) * (1 - 0.55 * Math.max(0, Math.sin(a)));
    const arc = Array.from({ length: 9 }, (_, j) => {
      const f = j / 8;
      const radius = 0.35 + 0.65 * Math.sin(f * 2.36) + hash(seed + j + 2) * 0.51;
      return polar(x, g + 0.05 + (1 - f) * height, z, radius, a + 0.64 * f + 0.45 * hash(seed + j + 11));
    });
    B.ribbon(B.tintBuf, arc, 0.11, blue, 0.74 * flash, blue, flash, 0.062);
    B.ribbon(B.veilBuf, arc, 0.56, blue, flash, blue, flash, 0.31);
    B.ribbon(B.glowBuf, arc, 0.043, white, flash, white, flash, 0.022);
    const fork = [arc[3], polar(x, g + height * 0.41, z, 1.42, a + 0.18), polar(x, g + 0.23, z, 1.58, a - 0.05)];
    B.ribbon(B.glowBuf, fork, 0.032, white, flash, blue, 0.35 * flash, 0.006);
    B.blob(B.glowBuf, ...arc[8], 0.26, white, flash);
  }}

function vapour(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal, frost: boolean) {
  const fog: RGB = frost ? [0.72, 0.92, 1] : [0.37, 0.82, 0.97];
  // Low banks of vapour spill out from the robe. Mist curls higher at the back.
  for (let i = 0; i < (frost ? 18 : 36); i++) {
    const phase = t * (0.36 + 0.32 * hash(i)) + hash(i + 80);
    const f = phase % 1, seed = i + Math.floor(phase) * 53;
    const a = i * 2.4 + hash(seed) + f * (frost ? 0.35 : 1.5);
    const lift = (0.42 + hash(seed + 37)) * (1 - 0.7 * Math.max(0, Math.sin(a)));
    const h = frost ? 0.18 : 0.14 + lift * Math.sin(f * Math.PI);
    const p = polar(x, g + h, z, 0.46 + 1.43 * f, a);
    const alpha = k * Math.sin(Math.PI * f);
    const size = 0.38 + 0.5 * f;
    B.blob(B.tintBuf, ...p, size, frost ? fog : pal.mid, 0.39 * alpha);
    B.blob(B.tintBuf, p[0], p[1] + 0.17, p[2], size * 0.92, fog, 0.46 * alpha);
    B.blob(B.glowBuf, ...p, size, fog, alpha * 0.13);
    if (!frost && i % 6 === 0) {
      const [px,, pz] = polar(x, g, z, 0.72 + 0.88 * hash(seed + 3), i * 2.4);
      // Short arcs keep the expanding ripples round even at small radii.
      for (let j = 0; j < 4; j++) {
        const start = j * tau / 4, end = start + tau / 4;
        B.circle(B.tintBuf, px, pz, 0.08 + 0.54 * f, 0.056, pal.deep, alpha * 0.46, start, end);
        B.circle(B.glowBuf, px, pz, 0.05 + 0.54 * f, 0.034, fog, alpha * 0.84, start, end);
      }
    }
  }
  if (!frost) return;
  // Bipyramids with one sunlit face and a darker, shorter lower point.
  for (let i = 0; i < 13; i++) {
    const a = i * tau / 13 + 0.19 * Math.sin(1.6 * t + i);
    const phase = t * (0.44 + 0.2 * hash(i)) + hash(i + 4);
    const f = phase % 1, size = Math.sin(Math.PI * f) ** 0.45;
    const h = (0.45 + 1.55 * hash(i + 72)) * (1 - 0.58 * Math.max(0, Math.sin(a)));
    const r = 0.98 + 0.23 * Math.sin(i + t * 2);
    const y = g + h + 0.14 * Math.sin(t * 3 + i);
    const p = polar(x, y, z, r, a);
    const length = size * (0.41 + hash(i + 34) * 0.38);
    const tip = polar(x, y + length, z, r + length * 0.51, a);
    const base = polar(x, y - length * 0.55, z, r - length * 0.28, a);
    const side = (j: number) => polar(p[0], y, p[2], length * 0.37, i + t + j * tau / 4);
    const faces: RGB[] = [[0.08, 0.48, 0.89], fog, [0.035, 0.23, 0.57], [1, 1, 1]];
    for (let j = 0; j < 4; j++) {
      const u = side(j), v = side(j + 1);
      B.tri(B.tintBuf, u, v, tip, faces[j], k, faces[j], k, fog, k);
      B.tri(B.tintBuf, u, v, base, faces[j], k, faces[j], k, pal.mid, k);
    }
    B.ribbon(B.glowBuf, [base, side(3), tip], 0.038 * size, fog, k);
    B.blob(B.glowBuf, ...tip, 0.19 * size, fog, k * (0.6 + 0.5 * Math.cos(i + 6 * t)));
  }}

function haste(B: Batch, x: number, z: number, path: ReturnType<HasteTrail['path']> | undefined, t: number, k: number) {
  const g = B.ground(x, z);
  const pulse = 0.85 + 0.15 * Math.sin(t * 13);
  B.blob(B.glowBuf, x, g + 0.28, z, 0.78, violet, 0.46 * pulse * k);
  if (!path) return;

  // Smear the hem, shoulders and brim at different lengths.
  for (let i = 0; i < 12; i++) {
    const band = i % 3;
    const side = i % 2 ? -1 : 1;
    const h = [0.23, 1.07, 1.91][band] + 0.4 * (hash(i + 8) - 0.5);
    const out = side * (0.23 + 0.32 * hash(i + 72));
    const length = (33 - band * 6) * (0.78 + 0.22 * hash(i + 13) + 0.06 * Math.sin(t * 9 + i));
    const p = (u: number): V3 => {
      const age = Math.min(tail - 1, 1 + length * u), j = Math.floor(age), f = age - j;
      const a = path[j], b = path[j + 1];
      const r = out * (1 + 0.18 * u);
      return [
        x + (a.x - r * a.dz) * (1 - f) + (b.x - r * b.dz) * f,
        g + h + u * (0.09 * Math.sin(9 * t + i - 5 * u) - 0.1 * band),
        z + (a.z + r * a.dx) * (1 - f) + (b.z + r * b.dx) * f,
      ];
    };
    const line = Array.from({ length: 13 }, (_, j) => p(j / 12));
    B.ribbon(B.tintBuf, line, 0.24, violet, 0.15 * k, violet, 0, 0.01);
    B.ribbon(B.veilBuf, line, 0.54, violet, 0.39 * k * pulse, violet, 0, 0.03);
    const f = (t * 2.55 + hash(i + 31)) % 1;
    const glint = 0.67 * k * Math.sin(f * Math.PI);
    B.blob(B.glowBuf, ...p(f), 0.047, lilac, glint);
    B.ribbon(B.glowBuf, [p(f), p(Math.min(1, f + 0.29))], 0.061, lilac, glint, violet, 0, 0.006);
  }
}
