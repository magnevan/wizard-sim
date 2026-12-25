/**
 * What the moving power sources share (water-stream.ts, storm-ball.ts, snow-star.ts): chance that is the same on every load,
 * noise that never repeats while anybody watches, a wind, and one picture of noise. The sim reads none of it.
 */
import * as THREE from 'three';
import { rng } from '../world/foliage';

export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

const rnd = rng(7), some = (a: number, b: number): number => a + rnd() * (b - a);
/** Smooth noise along x, -1 to 1, another for each seed. */
const TABLE = Float32Array.from({ length: 4096 }, () => some(-1, 1));
export function wander(seed: number, x: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10), a = (i * 31 + seed * 977) & 4095, b = ((i + 1) * 31 + seed * 977) & 4095;
  return TABLE[a] + (TABLE[b] - TABLE[a]) * u;
}

/** Three crossings of waves whose phases drift apart, so the swirl has no period. */
const WAVES = Array.from({ length: 18 }, (_, i) => ({ at: some(0, TAU), pace: some(0.5, 1.4) * (1 + Math.floor(i / 6) * 0.7) })), PHASE = new Float64Array(18);
/** Sines read from a table: a wind asks for eighteen a thing it blows. `x` counts in the table's steps. */
const TURNS = 4096 / TAU, SINE = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i / TURNS)), sin = (x: number): number => SINE[x & 4095], cos = (x: number): number => SINE[(x + 1024) & 4095];
/** The wind that swirlAt() last read. */
export const swirl = { x: 0, y: 0, z: 0 };
/** Set the wind to time t, s: whoever reads it sets it first, once a frame. */
export function swirlTo(t: number): void { for (let i = 0; i < 18; i++) PHASE[i] = ((WAVES[i].at + t * WAVES[i].pace) % TAU) * TURNS; }
export function swirlAt(x: number, y: number, z: number): void {
  let vx = 0, vy = 0, vz = 0, k = 22 * TURNS, a = 0.5;
  for (let p = 0; p < 18; p += 6) {
    vx += a * (sin(k * z + PHASE[p]) + cos(k * 0.83 * y + PHASE[p + 1]));
    vy += a * (sin(k * x + PHASE[p + 2]) + cos(k * 0.91 * z + PHASE[p + 3]));
    vz += a * (sin(k * 0.87 * y + PHASE[p + 4]) + cos(k * 1.07 * x + PHASE[p + 5]));
    k *= 1.93; a *= 0.55;
  }
  swirl.x = vx; swirl.y = vy; swirl.z = vz;
}

let shared: THREE.DataTexture | undefined;
/** One picture of noise, 64 to a side, that can be read as a solid of it: green is red moved by a layer's step. */
export function noisePicture(): THREE.DataTexture {
  if (shared) return shared;
  const n = 64, px = new Uint8Array(n * n * 4), v = Uint8Array.from({ length: n * n }, () => rnd() * 256);
  for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0; px[i * 4] = v[i]; px[i * 4 + 1] = v[((y + 17) % n) * n + ((x + 37) % n)]; px[i * 4 + 3] = 255; }
  shared = new THREE.DataTexture(px, n, n);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.magFilter = shared.minFilter = THREE.LinearFilter; shared.needsUpdate = true;
  return shared;
}
