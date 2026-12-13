import { EL, N_EL, MAX_SEATS, hasted, type World } from '@wizard-sim/sim';
import { bodySigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Family } from './standins-notes';
import type { Pal } from './standins';
import type { Batch, RGB } from './standins-batch';

const tau = Math.PI * 2, violet: RGB = [.66, 0, 1], lilac: RGB = [2.1, 1.05, 3];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];

/** Sigil on a body: an aura's chalk ring and rising motes, and Haste's speed streaks (Sigil alone on yourself). */
export class BodySigils {
  draw(w: World, B: Batch, t: number, at: (i: number) => [number, number], flags: Record<Family, boolean>,
    pal: (id: number) => Pal, lead: (a: Uint8Array, i: number) => number): void {
    const s = w.seats, b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i] || flags.aura || !s.aura[i]) continue;
      const [x, z] = at(i);
      const id = lead(s.auraEls, i) || EL.sigil; // Haste carries no element: Sigil's own colour
      const flicker = id === EL.arcane ? .68 + .32 * Math.sin(16 * t + 2 * Math.sin(29 * t)) : 1;
      const power = K.uKAura.v * flicker;
      ring(B, x, z, 1.14, t * .23, power, pal(id));
      rise(B, x, z, t, power, pal(id));
      if (s.auraEls[i * N_EL + EL.lightning - 1]) crackle(B, x, z, t, power);
      if (hasted(w, i)) haste(B, x, z, b.vx[i], b.vy[i], t, power);
    }
  }
}

function line(B: Batch, path: V3[], width: number, power: number, tint: RGB = lilac) {
  B.ribbon(B.glowBuf, path, width * 3, violet, power * .26);
  B.ribbon(B.glowBuf, path, width * 1.7, violet, power);
  B.ribbon(B.glowBuf, path, width * .78, tint, power);
}

function ring(B: Batch, x: number, z: number, r: number, turn: number, power: number, pal: Pal) {
  const at = (a: number, radius = 1): V3 => {
    const px = x + r * radius * Math.cos(a), pz = z + r * radius * Math.sin(a);
    return [px, B.gy(px, pz), pz];
  };
  line(B, Array.from({ length: 57 }, (_, i) => at(turn + i * tau / 56)), .039, power);
  for (let i = 0; i < 7; i++) {
    const a = turn + i * tau / 7, p = at(a, .82), b = a + tau / 14;
    line(B, [p, at(a + 2 * tau / 7, .82)], .031, power * .76);
    line(B, [at(b - .09, .84), at(b, .93), at(b + .09, .84), at(b, .76), at(b - .09, .84)], .025, power);
    B.ribbon(B.glowBuf, [at(a - .25), at(a), at(a + .25)], .097, pal.mid, power);
    B.ring(B.glowBuf, p[0], p[2], 0, .27, pal.mid, power, pal.mid, 0);
    B.ring(B.glowBuf, p[0], p[2], 0, .133, pal.light, power, pal.deep, power);
    B.blob(B.glowBuf, ...p, .076, pal.light, power, .72);
  }
}

function rise(B: Batch, x: number, z: number, t: number, k: number, pal: Pal) {
  const g = B.ground(x, z);
  for (let i = 0; i < 3; i++) {
    const path = Array.from({ length: 12 }, (_, j) => polar(x, g + .07 + j * .17, z, .94 - j * .017, t * .74 + i * tau / 3 + j * .09));
    B.ribbon(B.glowBuf, path, .042, pal.mid, k, lilac, 0, .012);
  }
  for (let i = 0; i < 13; i++) {
    const f = (t * .61 + hash(i)) % 1, a = t * .74 + i * 2.4 + f, p = polar(x, g + .08 + f * 2.2, z, .96 - f * .15, a);
    const alpha = Math.sin(f * Math.PI) * k;
    B.blob(B.glowBuf, ...p, .122, pal.mid, alpha, .05);
    B.blob(B.glowBuf, ...p, .044, pal.light, alpha, .8);
  }
}

function crackle(B: Batch, x: number, z: number, t: number, power: number) {
  for (let i = 0; i < 3; i++) {
    const beat = t * 9 + i / 3, seed = Math.floor(beat) * 31 + i * 91;
    const a = tau * (i + hash(seed)) / 3;
    const path = Array.from({ length: 9 }, (_, j) => {
      const f = j / 8, lift = Math.sin(f * Math.PI);
      const p = polar(x, 0, z, 1.14 + lift * (hash(seed + j) - .5) * .38, a + f * .84);
      p[1] = B.gy(p[0], p[2]) + lift * (.08 + .36 * hash(seed + j + 11));
      return p;
    });
    line(B, path, .045, power * (1 - .65 * (beat % 1)), [2, 2.6, 4]);
  }
}

function haste(B: Batch, x: number, z: number, vx: number, vz: number, t: number, k: number) {
  const speed = Math.hypot(vx, vz);
  if (speed < .4) return;
  for (let i = 0; i < 6; i++) {
    const f = (t * 3.5 + i * .37) % 1, side = (i % 2 ? 1 : -1) * (.47 + hash(i) * .28);
    const h = B.ground(x, z) + .22 + hash(i + 33) * 1.25;
    const at = (r: number): V3 => [x - (vx * r + vz * side) / speed, h, z - (vz * r - vx * side) / speed];
    const a = Math.min(speed / 4, 1) * k * Math.sin(f * Math.PI);
    const path = [at(.16 + f), at(1 + f), at(2.45 + f)];
    B.ribbon(B.glowBuf, path, .138, violet, a, violet, 0, .022);
    B.ribbon(B.glowBuf, path, .073, lilac, a, lilac, 0, .013);
  }
}
