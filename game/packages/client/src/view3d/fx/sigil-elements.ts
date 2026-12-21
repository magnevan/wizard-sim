import { EL } from '@wizard-sim/sim';
import { hash, type V3 } from './math';
import type { Batch, RGB } from './standins-batch';

// A saturated rim holds the colour on pale paving. The HDR centre stays visible at a few pixels.
export const cores: Record<number, [RGB, RGB]> = {
  [EL.lightning]: [
    [0.24, 0.12, 1.5],
    [3, 2.8, 5],
  ],
  [EL.fire]: [
    [1, 0.055, 0.002],
    [4, 1.1, 0.045],
  ],
  [EL.cold]: [
    [0.024, 0.44, 1.4],
    [1.25, 3.2, 5],
  ],
  [EL.ice]: [
    [0.01, 0.65, 0.85],
    [1.4, 4, 4],
  ],
  [EL.water]: [
    [0.015, 0.36, 0.58],
    [1.35, 3, 3.5],
  ],
  [EL.arcane]: [
    [1, 0.002, 0.45],
    [5, 1.45, 3.8],
  ],
  [EL.earth]: [
    [0.37, 0.092, 0.012],
    [2.1, 0.93, 0.12],
  ],
  [EL.life]: [
    [0.007, 0.66, 0.08],
    [0.5, 3, 0.45],
  ],
  [EL.steam]: [
    [0.54, 0.54, 0.64],
    [3, 3, 3],
  ],
};

/** Local elemental motion, scaled down for the points of a floor inscription. */
export function elementalWisp(B: Batch, p: V3, el: number, r: number, t: number, power: number): void {
  const [mid, hot] = cores[el] ?? cores[EL.steam];
  const at = (x: number, y: number): V3 => [
    p[0] + r * (B.right.x * x + B.up.x * y),
    p[1] + r * (B.right.y * x + B.up.y * y),
    p[2] + r * (B.right.z * x + B.up.z * y),
  ];
  const polar = (a: number, d: number) => at(d * Math.cos(a), d * Math.sin(a));
  const puff = (q: V3, size: number, c: RGB, a: number) => B.blob(B.glowBuf, ...q, size * r, c, a * power);
  const trail = (path: V3[], width: number, c: RGB, a: number) =>
    B.ribbon(B.glowBuf, path, r * width, c, a * power, mid, 0, 0);

  if (el === EL.lightning) {
    // Stagger the discharges. Each one crawls around the shell before a
    // short branch breaks away, leaving dark gaps between the white arcs.
    for (let i = 0; i < 4; i++) {
      const phase = t * 9 + i * 0.27, seed = Math.floor(phase) * 41 + i * 137;
      const a = i * 1.57 + t * 2 + hash(seed);
      const flash = 0.36 + 0.64 * Math.sin(Math.PI * (phase % 1));
      const strength = power * flash;
      const path = [polar(a - 0.4, 0.19)];
      for (let j = 0; j < 7; j++) {
        path.push(polar(a + j * 0.28, 0.53 + 0.47 * hash(seed + j)));
      }
      path.push(polar(a + 2, 0.29));
      B.ribbon(B.glowBuf, path, r * 0.31, mid, strength * 0.64);
      B.ribbon(B.glowBuf, path, r * 0.095, hot, strength, hot, strength, r * 0.045);
      const tip = polar(a + 1.42, 1.05 + 0.43 * hash(seed + 11));
      trail([path[4], polar(a + 1.14, 1.04), polar(a + 1.03, 1.12), tip], 0.11, hot, flash);
    }
    return;
  }

  if (el === EL.arcane) {
    // A violet void swallowing loose sparks. A single surge crosses the core.
    const pulse = 0.5 + 0.5 * Math.sin(5 * t);
    const tilt = 0.28 + 0.15 * Math.sin(1.8 * t);
    const dark: RGB = [0.032, 0.001, 0.081];
    puff(p, 1.48, mid, 0.84);
    B.blob(B.glowBuf, ...p, r * 0.76, dark, power, 0.36);
    for (let i = 0; i < 9; i++) {
      const f = (t * (0.71 + hash(i)) + hash(i + 17)) % 1;
      const a = 6.28 * hash(i + 31) + t * 0.34;
      const q = (u: number) => polar(a + u * u, 1.54 - u);
      const heat = Math.sin(Math.PI * f);
      trail([q(f), q(f - 0.12), q(f - 0.28)], 0.14, mid, heat);
      puff(q(f), 0.085, hot, heat);
    }
    const crescent = Array.from({ length: 10 }, (_, j) => polar(tilt + 0.06 + j * 0.32, 0.64));
    trail(crescent, 0.23, hot, 0.91);
    for (const side of [-1, 1]) {
      const tip = polar(tilt, side * (1.1 + 0.54 * pulse));
      trail([p, tip], 0.27, mid, 0.88);
      B.ribbon(B.glowBuf, [p, tip], r * 0.145, hot, power, mid, 0, 0);
    }
    puff(crescent[0], 0.17 + 0.07 * pulse, hot, 1);
    return;
  }

  if (el === EL.earth) {
    // A broken, tumbling stone with light caught on the upper facets.
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7 + t * 1.8;
      const edge = (j: number) => polar(a + j * Math.PI * 2 / 7, 0.72 + 0.22 * hash((i + j) % 7));
      const shade: RGB = [0.09, 0.035, 0.016];
      B.tri(B.tintBuf, at(-0.17, 0.19), edge(0), edge(1), mid, power, Math.sin(a) > 0 ? hot : shade, power, shade, power);
      if (i % 2) puff(polar(a, 1.17), 0.12, hot, 0.94);
    }
    return;
  }

  for (let i = 0; i < 5; i++) {
    const f = (t * (el === EL.fire ? 1.8 : 0.92) + i * 0.4 + hash(i)) % 1;
    const a = t * 2.3 + i * Math.PI * 2 / 5;
    const heat = Math.sin(f * Math.PI), sway = Math.sin(t * 8 + i * 5);
    if (el === EL.fire) {
      const x = (i - 2) * 0.29, h = (1.8 - Math.abs(x)) * (0.8 + 0.21 * sway);
      const flame = [at(x, -0.26), at(x + 0.2 * sway, h * 0.42), at(x - 0.28 * sway, h * 0.71), at(x + 0.34 * sway, h)];
      trail(flame, 0.73, mid, 0.93);
      trail(flame.slice(0, 3), 0.36, hot, 0.9);
      puff(at(x + 0.3 * sway, 0.5 + 1.6 * f), 0.09, hot, heat);
    } else if (el === EL.cold || el === EL.ice) {
      const length = el === EL.ice ? 1.42 : 1.07;
      const tip = polar(a, length + 0.18 * sway);
      B.tri(B.glowBuf, polar(a - 0.46, 0.42), tip, polar(a + 0.3, 0.48), mid, power, hot, power, hot, power);
      puff(at(Math.cos(a) * 0.89, 0.44 - f * 1.8), 0.12, hot, heat);
    } else if (el === EL.water) {
      const drop = (u: number) => at(Math.cos(a) * (0.45 + u), 4.5 * u * (1 - u) - u);
      trail([drop(f), drop(f - 0.19)], 0.24, hot, heat);
      puff(drop(f), 0.19, hot, heat);
    } else if (el === EL.life) {
      const x = Math.cos(a) * (0.68 + f * 0.54), y = Math.sin(a) * (0.68 + f * 0.54);
      B.ribbon(B.glowBuf, [at(x - 0.22, y), at(x + 0.22, y)], r * 0.13, hot, power * heat);
      B.ribbon(B.glowBuf, [at(x, y - 0.22), at(x, y + 0.22)], r * 0.13, hot, power * heat);
    } else {
      puff(at(Math.cos(a) * (0.37 + f), 1.6 * f), 0.48 + f * 0.45, hot, heat * 0.55);
    }
  }
}
