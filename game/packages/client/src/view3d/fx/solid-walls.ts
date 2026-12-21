/** Cast stone and ice. All variation is keyed to the segment, including during replay. */
import type { Batch, RGB } from './standins-batch';
import type { V3 } from './math';

const hash = (n: number): number => { const x = Math.sin(n * 12.9898 + 3.7) * 43758.5453; return x - Math.floor(x); };
const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
const slate: RGB = [0.21, 0.135, 0.095], snow: RGB = [0.77, 1.1, 1.38], shadow: RGB = [0.026, 0.017, 0.033];
const frost: RGB = [0.035, 0.32, 0.65], gold: RGB = [1.15, 0.48, 0.09];

export function solidSegment(B: Batch, ax: number, az: number, bx: number, bz: number, ice: boolean,
  hp: number, age: number, seed: number, extra?: RGB, charge = 0): void {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.001 || age <= 0) return;
  const dx = (bx - ax) / len, dz = (bz - az) / len;
  const light = extra ?? (ice ? snow : gold);
  const rise = Math.min(1, age / (ice ? 0.24 : 0.32));
  const hurt = 1 - hp;
  // a charged wall (Arcane in the stone) fills its seams with the magic it has stored: they widen, brighten and branch
  // as it fills, and throb faster near full, so a co-op partner can see the burst coming
  const throb = charge > 0 ? 0.7 + 0.3 * Math.sin(age * (4 + 8 * charge) + seed) : 0, ch = charge * throb;
  const count = Math.max(1, Math.round(len / (ice ? 0.48 : 0.88)));
  const step = len / count;
  B.strip(B.tintBuf, ax, az, bx, bz, 1.1 * rise, shadow, ice ? 0.14 : 0.43);
  B.strip(B.glowBuf, ax, az, bx, bz, 0.82 * rise, light, (1 - rise) * 0.52);

  // A tall spine plus shorter, outward-leaning buttresses on both faces.
  for (let i = 0; i < count * 3; i++) {
    const id = seed + i * 91, rand = (j: number) => hash(id + j);
    const side = i % 3, sign = side === 1 ? 1 : -1;
    const along = (Math.floor(i / 3) + 0.5 + (side ? (rand(1) - 0.5) * 0.72 : 0)) * step;
    const out = side ? sign * (0.25 + rand(2) * 0.11) : 0;
    const x = ax + dx * along - dz * out, z = az + dz * along + dx * out;
    const g = B.ground(x, z);
    const f = Math.max(0, Math.min(1, (rise - rand(3) * 0.25) / 0.75));
    if (!f) continue;
    const grow = 1 - (1 - f) ** 3 + Math.sin(f * Math.PI) * 0.13;
    const h = grow * (side ? 0.38 + rand(4) * (ice ? 1.23 : 0.87) : ice ? 1.78 + rand(5) * 0.86 : 1.66 + rand(5) * 0.48)
      * (1 - hurt * (0.34 + 0.45 * rand(6)));
    const w = step * (side ? 0.34 : 0.64), depth = side ? 0.18 : ice ? 0.34 : 0.42;
    const tilt = (rand(7) - 0.5) * (ice ? 0.78 : 0.37) * grow;
    const lean = (side ? sign : rand(8) - 0.5) * (ice ? 0.31 : 0.19) * grow;
    const point = (u: number, v: number, y: number): V3 => {
      const a = u * w + tilt * y, b = v * depth + lean * y;
      return [x + dx * a - dz * b, g + h * y, z + dz * a + dx * b];
    };
    const ledge: V3[] = [], joint: V3[] = [];
    const base: V3[] = [], shoulder: V3[] = [], cap: V3[] = [];
    const tip = ice ? point(0, 0, 1) : point(rand(82) * 0.6 - 0.3, 0, 1.04 + rand(83) * 0.09);
    const pitch = (rand(9) - 0.5) * 0.39;
    for (let j = 0; j < 6; j++) {
      const a = j * Math.PI / 3 + (rand(10) - 0.5) * 0.35;
      const u = Math.cos(a), v = Math.sin(a);
      const bevel = ice ? 0.36 + 0.41 * rand(11 + j) : 0.8 + pitch * u + rand(11 + j) * 0.09;
      base.push(point(u * 1.09, v * 1.2, -0.025));
      if (!ice) {
        const split = Math.min(bevel - 0.12, 0.24 + rand(77) * 0.23 - pitch * u * 0.38 + 0.12 * rand(61 + j));
        ledge.push(point(1.09 * u, v * 1.18, split));
        joint.push(point(0.9 * u, v * 0.92, split + 0.052));
      }
      shoulder.push(point(u * (ice ? 0.77 : 0.91), v * 0.89, bevel));
      cap.push(ice ? tip : point(u * (0.45 + rand(84) * 0.32), v * 0.59, 1 + pitch * u));
    }
    const stone = mul(slate, 0.78 + rand(18) * 0.44);
    for (let j = 0; j < 6; j++) {
      const next = (j + 1) % 6;
      const a = base[j], b = base[next], c = shoulder[next], d = shoulder[j];
      const e = cap[j], l = cap[next];
      const sun = 0.78 + 0.36 * Math.cos((j + 0.5) * Math.PI / 3 + Math.atan2(dz, dx) - 2.5);
      const shade = ice ? sun * (0.63 + 0.61 * rand(20 + j)) : (0.27 + sun * 0.72) * (0.92 + 0.16 * rand(20 + j));
      const face = mul(ice ? frost : stone, shade);
      const bottom = mul(face, ice ? 0.22 : 0.31);
      // Opaque rock. Ice has a deep blue foot and pale, translucent split facets.
      const buf = ice ? B.tintBuf : B.stoneBuf;
      if (ice) {
        B.tri(buf, a, b, c, bottom, 0.61, bottom, 0.61, face, 0.48);
        B.tri(buf, a, c, d, bottom, 0.61, mul(face, 1.23), 0.45, mul(face, 1.23), 0.45);
        B.tri(buf, d, c, tip, mul(snow, shade * 0.74), 0.43, face, 0.46, snow, 0.63);
        B.tri(B.glowBuf, d, lerp(d, c, 0.092), tip, light, 0.55, light, 0.05, snow, 0.88);
      } else {
        const low = ledge[j], high = ledge[next], m = joint[j], n = joint[next];
        B.quad(buf, a, b, high, low, bottom, 1, mul(face, 0.84), 1);
        B.quad(buf, low, high, n, m, mul(face, 1.65), 1, shadow, 1);
        B.tri(buf, m, n, d, bottom, 1, bottom, 1, face, 1);
        B.tri(buf, n, c, d, bottom, 1, face, 1, face, 1);
        if (!side && (extra || rand(70 + j) > 0.52)) {
          B.tri(B.glowBuf, m, n, lerp(lerp(m, n, 0.5), d, 0.15), light, 0.34, light, 0.92, light, 0);
        }
        B.quad(buf, d, c, l, e, mul(face, 1.45), 1, mul(face, 1.62), 1);
        B.tri(buf, e, l, tip, mul(stone, 1.46 + 0.12 * rand(28 + j)), 1);
      }
      // A broken seam traverses adjacent facets. Open it as health falls.
      if (!side && (hurt > 0.12 || extra || rise < 1 || charge > 0)) {
        const start = ice ? a : joint[j], end = ice ? b : joint[next];
        const left = lerp(start, d, 0.35 + 0.33 * rand(37 + j));
        const right = lerp(end, c, 0.35 + 0.33 * rand(37 + next));
        const mid = lerp(lerp(start, end, 0.58), lerp(d, c, 0.58), 0.34 + rand(45 + j) * 0.38);
        const seam = [left, mid, right];
        if (hurt > 0.12) B.ribbon(B.tintBuf, seam, 0.026 + hurt * 0.085, shadow, 0.67);
        B.ribbon(B.glowBuf, seam, 0.014 + hurt * 0.031 + 0.05 * ch, ch > 0 ? mul(light, 1 + 0.8 * ch) : light, Math.min(1, hurt + 1 - rise + (extra ? 0.74 : 0) + ch));
        const branch = Math.max(hurt > 0.27 + rand(53 + j) * 0.41 ? hurt : 0, charge > 0.15 + rand(53 + j) * 0.6 ? ch : 0);
        if (branch > 0) {
          B.ribbon(B.glowBuf, [mid, lerp(d, c, 0.28), e], 0.043, ch > 0 ? mul(light, 1 + 0.5 * ch) : light, branch, light, 0.08, 0.006);
        }
      }
    }
  }
  if (ch > 0) B.blob(B.glowBuf, (ax + bx) / 2, B.ground(ax, az) + 0.3, (az + bz) / 2, 0.6 + len * 0.5, light, 0.45 * ch);
  if (rise < 1) B.blob(B.glowBuf, (ax + bx) / 2, B.ground(ax, az) + 0.22, (az + bz) / 2, 1.12, light, 0.65 * (1 - rise));
}

/** Debris starts at wall height, falls to the local floor and shrinks away. */
export function wallDebris(B: Batch, x: number, z: number, ice: boolean, age: number): void {
  const seed = x * 72 + z * 113;
  for (let i = 0; i < 15; i++) {
    const a = hash(seed + i) * Math.PI * 2, speed = (0.4 + hash(seed + i + 17) * 1.9) * (ice ? 1.5 : 1);
    const px = x + Math.cos(a) * speed * age, pz = z + Math.sin(a) * speed * age;
    const r = (0.05 + hash(seed + i + 35) * 0.14) * (ice ? 0.57 : 1) * Math.min(1, (0.9 - age) * 4);
    const y = Math.max(r * 0.65, 0.25 + hash(seed + i + 51) * 1.5 + 2.3 * age - 10 * age * age);
    B.ball(px, B.ground(px, pz) + y, pz, r, ice ? snow : slate, true, [Math.cos(a), Math.sin(a)], ice ? 2.3 : 1.18, a + age * 7);
  }
  B.blob(B.glowBuf, x, B.ground(x, z) + 0.35, z, 0.62 + age, ice ? snow : slate, 0.67 * (1 - age / 0.9));
}
