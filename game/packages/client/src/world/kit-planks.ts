/**
 * A country bridge's boards: laid across the way, each a board of its own, no two alike, their ends ragged over the
 * water. They lie on the deck floor the compiler makes, which bodies walk on. Drawn only. why: code/2026-12-27-where-the-way-ends
 */
import * as THREE from 'three';

/** wide: a board's least and most width; gap between two; thick, how high they stand; how much an end may stick out past the deck; how far one lies askew (all u). The rows of boards in the deck's picture. */
export const BOARD = { wide: [0.8, 1.15] as const, gap: 0.05, thick: 0.1, ends: 0.28, askew: 0.05, rows: 8, u: 5 };
/** Where wheels roll over the boards: half the gauge either side of the middle, how wide a track is worn, and how much paler (red, green, blue: worn wood is greyer); and the dry earth they carry on: how far on to the bridge (u), and how much paler that is than the boards. */
const ROLLED = { off: 1.25, half: 0.42, pale: [1.32, 1.42, 1.5], earth: 3.2, dust: [1.75, 2.05, 2.3] };
/** Weathered oak over the picture, and how far a board strays from it. */
const TONE = { from: 0xfff0dc, to: 0xc8bfb4, stray: 0.14 };

/** Across a board, from its middle (u): how pale it is worn there and how much earth lies on it (0 to 1). */
const STRIPS = [-1, 1].flatMap((side) => { const { off, half } = ROLLED, one = [[off + half + 1.1, 0, 0], [off + half + 0.2, 0, 0.7], [off + half / 2, 1, 1], [off - half / 2, 1, 1], [off - half - 0.2, 0.15, 0.6]].map(([o, a, b]) => [side * o, a, b]); return side < 0 ? one : one.reverse(); });

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The boards of one deck: its outline (u) and its top (three's y). Null where the deck is no plain rectangle (two bridges in one). */
export function boards(outline: readonly number[][], top: number): THREE.BufferGeometry | null {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const area = Math.abs(outline.reduce((s, [ax, ay], i) => { const [bx, by] = outline[(i + 1) % outline.length]; return s + ax * by - bx * ay; }, 0)) / 2;
  if (area < 0.9 * (x1 - x0) * (y1 - y0)) return null;
  const alongX = x1 - x0 >= y1 - y0, [s0, s1, c0, c1] = alongX ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], a = new THREE.Color(TONE.from), b = new THREE.Color(TONE.to), c = new THREE.Color();
  const face = (q: number[][], t: number[][], shade: number) => { const n = pos.length / 3; for (let i = 0; i < 4; i++) { const [s, y, w] = q[i]; pos.push(alongX ? s : w, y, alongX ? w : s); uv.push(...t[i]); col.push(c.r * shade, c.g * shade, c.b * shade); } idx.push(...(alongX ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3])); };
  for (let s = s0, i = 0; s < s1 - 0.2; i++) {
    const seed = hash(s0 + i * 1.7, c0 + 3.1), more = hash(i + 0.5, c0 + s0), w = Math.min(s1 - s, BOARD.wide[0] + (BOARD.wide[1] - BOARD.wide[0]) * seed), e = s + w - BOARD.gap;
    const from = c0 - BOARD.ends * hash(i, s0 + 7), to = c1 + BOARD.ends * hash(i + 9, s0), skew = (more - 0.5) * 2 * BOARD.askew, y = top + BOARD.thick * (0.75 + 0.5 * seed), low = top - 0.02;
    c.copy(a).lerp(b, more).multiplyScalar(1 + (hash(i * 3.3, c1) - 0.5) * 2 * TONE.stray);
    // (one painted board of the picture, clear of the joints beside it, from anywhere along it)
    const row = Math.floor(more * BOARD.rows), v0 = (row + 0.14) / BOARD.rows, v1 = (row + 0.86) / BOARD.rows, u0 = seed * 7, u1 = u0 + (to - from) / BOARD.u;
    const P = (q: number, z: number, h: number): number[] => [q + (z === from ? -skew : skew), h, z];
    // (its top in strips across, so that each may be worn as wheels and feet have it: pale where they roll, brown with the earth they carry on at either end)
    const mid = (c0 + c1) / 2, near = Math.min(s + w / 2 - s0, s1 - s - w / 2), dirt = Math.max(0, 1 - near / (ROLLED.earth * (0.7 + 0.6 * hash(i, 5.5)))), n0 = pos.length / 3;
    const across = STRIPS.filter(([o]) => mid + o > from + 0.05 && mid + o < to - 0.05), strips = [from, ...across.map(([o]) => mid + o), to], wear = [[0, 0], ...across.map(([, pale, earth]) => [pale, earth]), [0, 0]];
    strips.forEach((z, k) => {
      const f = wear[k][0] * (0.6 + 0.8 * hash(i, k)), m = Math.min(1, dirt * wear[k][1] * (0.8 + 0.5 * hash(k, i))), t = (z - from) / (to - from), worn = [0, 1, 2].map((n) => { const w = 1 + (ROLLED.pale[n] - 1) * f; return w + (ROLLED.dust[n] - w) * m; });
      for (const [q, v] of [[s, v0], [e, v1]]) { const at = P(q, z, y); at[0] = q + (t * 2 - 1) * skew; pos.push(...(alongX ? at : [at[2], at[1], at[0]])); uv.push(u0 + (u1 - u0) * t, v); col.push(c.r * worn[0], c.g * worn[1], c.b * worn[2]); }
      if (k) { const v = n0 + k * 2, [A, B, C, D] = [v - 2, v - 1, v + 1, v]; idx.push(...(alongX ? [A, C, B, A, D, C] : [A, B, C, A, C, D])); }
    });
    // its two long sides and its two ends
    face([P(e, from, y), P(e, from, low), P(e, to, low), P(e, to, y)], [[u0, v1], [u0, v0], [u1, v0], [u1, v1]], 0.55);
    face([P(s, from, low), P(s, from, y), P(s, to, y), P(s, to, low)], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], 0.55);
    face([P(s, from, low), P(e, from, low), P(e, from, y), P(s, from, y)], [[u0, v0], [u0, v1], [u0 + 0.03, v1], [u0 + 0.03, v0]], 0.7);
    face([P(s, to, y), P(e, to, y), P(e, to, low), P(s, to, low)], [[u1, v0], [u1, v1], [u1 + 0.03, v1], [u1 + 0.03, v0]], 0.7);
    s += w;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
