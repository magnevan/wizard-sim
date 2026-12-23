/**
 * The stormy sea worked out ahead of time (view3d/storm-sea.ts draws it): Tessendorf's sum of waves, an inverse FFT over a
 * wind spectrum, made once as two short films that loop in space and in time. A frame then only reads two textures, and foam
 * can linger where a crest has folded, which a sea worked out on the spot can't do without remembering earlier frames.
 * The same numbers on every machine, near enough: nothing in the sim reads it. why: code/2026-12-23-storm-sea-baked
 */
/** The way the storm's waves travel on the ground (unit; x and the sim's y): from the upper left, so the game's camera sees their faces. */
export const STORM_GO: readonly [number, number] = [0.78 / Math.hypot(0.78, 0.62), 0.62 / Math.hypot(0.78, 0.62)];

export interface Waves { n?: number; size: number; frames: number; loop: number; short: number; long: number; peak: number; go: readonly [number, number]; spread: number; rms: number; chop: number; fold: number; fade: number; seed: number }
export interface Film { move: Uint8Array; skin: Uint8Array; moveBy: number; n: number; frames: number; size: number; loop: number }
/** Everything the sea is drawn from: the big waves, the chop, the foam's bubbles and some noise. */
export interface SeaBake { a: Film; b: Film; foam: Uint8Array; noise: Uint8Array }

/** In-place inverse FFT of one row of n complex numbers (n a power of two), stepping `st` through re and im from `o`. */
function fft(re: Float32Array, im: Float32Array, o: number, st: number, n: number, cos: Float32Array, sin: Float32Array): void {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = o + i * st, q = o + j * st; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const half = len >> 1, skip = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
      const c = cos[k * skip], s = sin[k * skip], p = o + (i + k) * st, q = p + half * st, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}
/**
 * One patch of sea, `size` u wide, `frames` steps of a `loop` s film, waves from `short` to `long` u, tallest at `peak`,
 * travelling along `go`; `spread` 0 (every way) .. 8 (all one way). Heights are scaled so that their spread (rms) is `rms` u.
 * Returns bytes, four a texel: `move` is the shift x, height, shift z (over `moveBy`); `skin` is slope x, slope z
 * (-2..2), how far the surface is squeezed (0..1 is -0.5..1.5; under 0 it folds) and the foam.
 */
export function bakeWaves({ n = 128, size, frames, loop, short, long, peak, go, spread, rms, chop, fold, fade, seed }: Waves): Film {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.28318 * rnd());
  const N = n * n, aR = new Float32Array(N), aI = new Float32Array(N), kx = new Float32Array(N), kz = new Float32Array(N), kl = new Float32Array(N), om = new Float32Array(N), beat = 2 * Math.PI / loop;
  let sum = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * n + i, x = (i < n / 2 ? i : i - n) * 2 * Math.PI / size, z = (j < n / 2 ? j : j - n) * 2 * Math.PI / size, k = Math.hypot(x, z), g1 = gauss(), g2 = gauss();
    kx[o] = x; kz[o] = z; kl[o] = k; if (!k) continue;
    const lam = 2 * Math.PI / k; om[o] = Math.max(1, Math.round(Math.sqrt(9.8 * k) / beat)) * beat;     // whole turns in one loop, so the film closes
    if (lam < short || lam > long) continue;
    const c = (x * go[0] + z * go[1]) / k, kp = 2 * Math.PI / peak, a = Math.sqrt(Math.exp(-1.25 * (kp / k) ** 2) / k ** 4) * Math.max(0, 0.5 + 0.5 * c) ** (spread / 2);
    aR[o] = g1 * a; aI[o] = g2 * a; sum += (g1 * g1 + g2 * g2) * a * a;
  }
  const scale = rms / Math.sqrt(sum / 2), cos = new Float32Array(n), sin = new Float32Array(n); for (let i = 0; i < n; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const R = new Float32Array(N), I = new Float32Array(N), X = new Float32Array(N), Z = new Float32Array(N), bin = new Float32Array(N), foam = new Float32Array(N), moveBy = rms * 4.5, slopeBy = 2 /* the shader's a.xy*4-2 */, cell = 2 * size / n;
  const move = new Uint8Array(N * 4 * frames), skin = new Uint8Array(N * 4 * frames), byte = (v: number): number => v < 0 ? 0 : v > 1 ? 255 : v * 255 + 0.5;
  const live: number[] = []; for (let o = 0; o < N; o++) if (aR[o] || aI[o]) live.push(o);
  // each wave is a·e^(i(k·x - wt)): the real part of the sum is the height, the imaginary part, taken along k, the shift that sharpens crests
  const sumAt = (t: number, re: Float32Array, im: Float32Array, w?: Float32Array): void => { re.fill(0); im.fill(0);
    for (const o of live) { const c = Math.cos(om[o] * t), d = -Math.sin(om[o] * t), m = w ? w[o] / kl[o] * scale : scale; re[o] = (aR[o] * c - aI[o] * d) * m; im[o] = (aR[o] * d + aI[o] * c) * m; }
    for (let j = 0; j < n; j++) fft(re, im, j * n, 1, n, cos, sin); for (let i = 0; i < n; i++) fft(re, im, i, n, n, cos, sin); };
  for (let f = 0; f < frames; f++) {
    const t = f / frames * loop, at = f * N * 4;
    sumAt(t, bin, X, kx); sumAt(t, bin, Z, kz); sumAt(t, R, I);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, q = at + o * 4, l = j * n + (i + n - 1) % n, r = j * n + (i + 1) % n, u = (j + n - 1) % n * n + i, d = (j + 1) % n * n + i;
      const xx = -chop * (X[r] - X[l]) / cell, zz = -chop * (Z[d] - Z[u]) / cell, xz = -chop * (X[d] - X[u]) / cell;
      move[q] = byte(0.5 - 0.5 * chop * X[o] / moveBy); move[q + 1] = byte(0.5 + 0.5 * R[o] / moveBy); move[q + 2] = byte(0.5 - 0.5 * chop * Z[o] / moveBy); move[q + 3] = 255;
      skin[q] = byte(0.5 + 0.5 * (R[r] - R[l]) / cell / slopeBy); skin[q + 1] = byte(0.5 + 0.5 * (R[d] - R[u]) / cell / slopeBy); skin[q + 2] = byte(((1 + xx) * (1 + zz) - xz * xz + 0.5) / 2);
    }
  }
  // foam is born where the surface folds and stays on that bit of water, fading, while the crest moves on. Twice round, so that the first frame has a past
  const keep = Math.exp(-loop / frames / fade);
  for (let f = 0; f < frames * 2; f++) { const at = f % frames * N * 4; for (let o = 0; o < N; o++) { const q = at + o * 4, born = Math.min(1, Math.max(0, (fold - (skin[q + 2] / 127.5 - 0.5)) / 0.35)); foam[o] = Math.max(foam[o] * keep, born); skin[q + 3] = foam[o] * 255; } }
  return { move, skin, moveBy, n, frames, size, loop };
}
/**
 * What foam is made of, as one repeating picture (n x n, two bytes used of four). r says how long each spot stays foam as
 * the foam thins: round holes open first and grow until only the threads between them are left. It is evened out, so that
 * foam of amount 0.3 covers three tenths of the water. g is the light on the bubbles, for foam that is still thick.
 */
export function bakeFoam(n = 512, seed = 21): Uint8Array {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, N = n * n, v = new Float32Array(N), bump = new Float32Array(N), TAU = 2 * Math.PI;
  // bubbles of three sizes; within a size each has its own width
  const sizes = [[13, 0.44], [30, 0.33], [71, 0.23]].map(([c, w]) => ({ c, w, x: Float32Array.from({ length: c * c }, rnd), y: Float32Array.from({ length: c * c }, rnd), r: Float32Array.from({ length: c * c }, () => 0.62 + 0.75 * rnd()) }));
  const ph = Array.from({ length: 8 }, () => rnd() * TAU);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = j / n * TAU, o = j * n + i;                          // bent, so that no row of cells shows
    const u = i / n + 0.018 * Math.sin(2 * b + ph[0]) + 0.012 * Math.sin(5 * b + 2 * a + ph[1]) + 0.006 * Math.sin(11 * a - 7 * b + ph[2]), w = j / n + 0.018 * Math.sin(3 * a + ph[3]) + 0.012 * Math.sin(4 * a - 3 * b + ph[4]) + 0.006 * Math.sin(9 * b + 8 * a + ph[5]);
    let sum = 0;
    for (const { c, w: weight, x, y, r } of sizes) {
      const X = u * c, Y = w * c, I = Math.floor(X), J = Math.floor(Y); let near = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((J + q) % c + c) % c * c + ((I + p) % c + c) % c, dx = I + p + x[k] - X, dy = J + q + y[k] - Y, d = (dx * dx + dy * dy) / (r[k] * r[k]); if (d < near) near = d; }
      const d = Math.min(1.2, Math.sqrt(near)); sum += weight * d; if (c > 13) bump[o] += (c > 30 ? 0.5 : 1) * Math.sqrt(Math.max(0, 1 - d * d)) / 1.45;      // each bubble a dome
    }
    v[o] = sum;
  }
  const out = new Uint8Array(N * 4), below = new Float32Array(4097), bin = (x: number): number => Math.min(4095, x / 1.2 * 4096 | 0);     // the share of spots that open before this one
  for (const x of v) below[bin(x) + 1]++; for (let k = 1; k <= 4096; k++) below[k] += below[k - 1];
  for (let o = 0; o < N; o++) out[o * 4] = (below[bin(v[o])] + below[bin(v[o]) + 1]) / 2 / N * 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, l = bump[j * n + (i + n - 1) % n] - bump[j * n + (i + 1) % n], u = bump[(j + n - 1) % n * n + i] - bump[(j + 1) % n * n + i]; out[o * 4 + 1] = Math.max(0, Math.min(255, 128 + 640 * (l * 0.9 - u * 0.5))); }
  return out;
}
/** Noise, 64 cells each way and 8 texels a cell, repeating: r three octaves, g and b one each. */
function bakeNoise(): Uint8Array {
  const N = 512, L = 8, S = 64; let s = 99; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const grid = [0, 1, 2, 3].map(() => Float32Array.from({ length: 256 * 256 }, rnd));
  const at = (g: Float32Array, x: number, y: number, n: number): number => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = i % n, b = (i + 1) % n, c = (j % n) * 256, d = ((j + 1) % n) * 256; return (g[c + a] * (1 - f) + g[c + b] * f) * (1 - h) + (g[d + a] * (1 - f) + g[d + b] * f) * h; };
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / L, y = j / L, o = (j * N + i) * 4;
    d[o] = 255 * (0.6 * at(grid[0], x, y, S) + 0.27 * at(grid[1], x * 2, y * 2, S * 2) + 0.13 * at(grid[1], x * 4 % 256, y * 4 % 256, 256)); d[o + 1] = 255 * at(grid[2], x, y, S); d[o + 2] = 255 * at(grid[3], x, y, S); }
  return d;
}

/** All of it: under a second of work, so a worker does it (storm-sea.ts). */
export function bakeSea(): SeaBake {
  const both = { n: 128, frames: 48, go: STORM_GO };
  return {
    a: bakeWaves({ ...both, size: 46, loop: 9.6, short: 2.6, long: 22, peak: 11, spread: 9, rms: 0.52, chop: 0.75, fold: 0.6, fade: 2.6, seed: 11 }),
    b: bakeWaves({ ...both, size: 13, loop: 5.2, short: 0.5, long: 2.6, peak: 2.4, spread: 3, rms: 0.075, chop: 1, fold: 0.5, fade: 0.7, seed: 5 }),
    foam: bakeFoam(), noise: bakeNoise(),
  };
}
