// A sea worked out ahead of time: Tessendorf's sum of waves (an inverse FFT over a wind spectrum), made once as a short
// film that loops in space and in time. A frame then only reads two textures, and foam can linger where a crest has
// folded, which a sea worked out on the spot can't do without remembering earlier frames.
/** In-place inverse FFT of one row of n complex numbers (n a power of two), stepping `st` through re and im from `o`. */
function fft(re, im, o, st, n, cos, sin) {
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
export function bakeWaves({ n = 128, size, frames, loop, short, long, peak, go, spread, rms, chop, fold, fade, seed }) {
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
  const move = new Uint8Array(N * 4 * frames), skin = new Uint8Array(N * 4 * frames), byte = (v) => v < 0 ? 0 : v > 1 ? 255 : v * 255 + 0.5;
  const live = []; for (let o = 0; o < N; o++) if (aR[o] || aI[o]) live.push(o);
  // each wave is a·e^(i(k·x - wt)): the real part of the sum is the height, the imaginary part, taken along k, the shift that sharpens crests
  const sumAt = (t, re, im, w) => { re.fill(0); im.fill(0);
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
