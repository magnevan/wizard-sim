/**
 * A country bridge's timber: boards laid across the way, each a board of its own, no two alike and worn pale where carts
 * go; a round log along either side; and stones under the logs' ends. All of it lies on the deck floor the compiler makes,
 * which bodies walk on. Drawn only. why: code/2026-12-27-where-the-way-ends, code/2026-12-28-logs-along-plank-bridges
 */
import * as THREE from 'three';
import type { Scree } from './kit-ground';

/** wide: a board's least and most width; gap between two; thick, how high they stand; how much an end may stick out past the deck; how far one lies askew (all u). The rows of boards in the deck's picture. */
export const BOARD = { wide: [0.5, 0.85] as const, gap: 0.045, thick: 0.1, ends: 0.28, askew: 0.05, rows: 8, u: 5 };
/** Weathered oak over the picture, and how far a board strays from it. */
const TONE = { from: 0xfff0dc, to: 0xc8bfb4, stray: 0.14 };

/** Where a cart's wheels go, from the way's middle, and half a track's width (u); how much paler the wood is worn there, and how dark it stays along the edges; the dust carried on to it at either end: how much it lights the picture up, and how far it reaches (u). */
const WORN = { at: 1.35, half: 0.45, pale: 1.75, edge: 0.8, dust: [2.5, 2.15, 1.65] as const, reach: 3.4 };
/** The log along either side: its radius, how far its middle lies out past the boards, and under their top, how far it runs on past the last board (u), and how much lighter and warmer than the picture it is. It lies on the bank like a kerb, and hangs over the water. */
export const LOG = { r: 0.46, out: 0.24, down: -0.08, on: 0.7, most: 13, sides: 9, tone: [1.75, 1.3, 0.9] };
/** The stones under a log's end: how many, their size, and how far they lie from it (u). */
const FOOT = { n: 4, r: [0.22, 0.42] as const, off: 0.55 };

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A deck's run: the way over it (ux, uy), and from s0 to s1 along that and c0 to c1 across it (u). Null where the deck is no plain rectangle (two bridges in one). */
interface Run { ux: number; uy: number; s0: number; s1: number; c0: number; c1: number }
function run(outline: readonly number[][]): Run | null {
  let best: Run | null = null, box = Infinity;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length], l = Math.hypot(bx - ax, by - ay); if (l < 0.5) return;
    // (always the way that leads right, or down the screen, so that a deck looks the same whichever corner its outline starts at)
    const q = bx - ax > 1e-6 * l || (Math.abs(bx - ax) <= 1e-6 * l && by > ay) ? 1 / l : -1 / l, ux = (bx - ax) * q, uy = (by - ay) * q;
    const s = outline.map(([x, y]) => x * ux + y * uy), c = outline.map(([x, y]) => y * ux - x * uy), r = { ux, uy, s0: Math.min(...s), s1: Math.max(...s), c0: Math.min(...c), c1: Math.max(...c) };
    const size = (r.s1 - r.s0) * (r.c1 - r.c0), longer = r.s1 - r.s0 >= r.c1 - r.c0;
    if (size < box - 1e-3 || (size < box + 1e-3 && longer && best && best.s1 - best.s0 < best.c1 - best.c0)) { box = size; best = r; }
  });
  const area = Math.abs(outline.reduce((s, [ax, ay], i) => { const [bx, by] = outline[(i + 1) % outline.length]; return s + ax * by - bx * ay; }, 0)) / 2;
  return best && area >= 0.9 * box ? best : null;
}
/** The place s u along a run and c u across it. */
const place = ({ ux, uy }: Run, s: number, c: number): [number, number] => [s * ux - c * uy, s * uy + c * ux];

/** The boards of one deck: its outline (u) and its top (three's y). */
export function boards(outline: readonly number[][], top: number): THREE.BufferGeometry | null {
  const way = run(outline); if (!way) return null;
  const { s0, s1, c0, c1 } = way, mid = (c0 + c1) / 2, dust = new THREE.Color(...WORN.dust);
  // (across the way: where a board's tone changes, and how worn it is there)
  const across = [-1, 1].flatMap((q) => [-2, -1, 1, 2].map((k) => mid + q * WORN.at + (k * WORN.half) / 1.3)).sort((p, q) => p - q);
  const worn = (w: number): number => Math.max(0, 1 - Math.max(0, Math.abs(Math.abs(w - mid) - WORN.at) - WORN.half * 0.7) / (WORN.half * 0.85));
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], a = new THREE.Color(TONE.from), b = new THREE.Color(TONE.to), c = new THREE.Color();
  const face = (q: number[][], t: number[][], shade: number) => { const n = pos.length / 3; for (let i = 0; i < 4; i++) { const [s, y, w] = q[i], [px, pz] = place(way, s, w); pos.push(px, y, pz); uv.push(...t[i]); col.push(c.r * shade, c.g * shade, c.b * shade); } idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
  for (let s = s0, i = 0; s < s1 - 0.2; i++) {
    const seed = hash(s0 + i * 1.7, c0 + 3.1), more = hash(i + 0.5, c0 + s0), w = Math.min(s1 - s, BOARD.wide[0] + (BOARD.wide[1] - BOARD.wide[0]) * seed), e = s + w - BOARD.gap;
    const from = c0 - BOARD.ends * hash(i, s0 + 7), to = c1 + BOARD.ends * hash(i + 9, s0), skew = (more - 0.5) * 2 * BOARD.askew, y = top + BOARD.thick * (0.75 + 0.5 * seed), low = top - 0.02;
    c.copy(a).lerp(b, more).multiplyScalar(1 + (hash(i * 3.3, c1) - 0.5) * 2 * TONE.stray);
    // (one painted board of the picture, clear of the joints beside it, from anywhere along it)
    const row = Math.floor(more * BOARD.rows), v0 = (row + 0.14) / BOARD.rows, v1 = (row + 0.86) / BOARD.rows, u0 = seed * 7, u1 = u0 + (to - from) / BOARD.u;
    const P = (q: number, z: number, h: number): number[] => [q + (z === from ? -skew : skew), h, z];
    const plain = c.clone(), near = Math.max(0, 1 - Math.min(s - s0, s1 - e) / WORN.reach), cuts = [from, ...across, to];
    for (let k = 1, n = pos.length / 3; k <= cuts.length; k++) {
      const z = cuts[k - 1], end = Math.max(0, 1 - Math.min(z - c0, c1 - z) / 1.6), t = worn(z);
      for (const [q, v] of [[s, v0], [e, v1]]) {
        const [px, pz] = place(way, q + ((z - mid) / (c1 - c0)) * 2 * skew, z); pos.push(px, y, pz); uv.push(u0 + (z - from) / BOARD.u, v);
        c.copy(plain).multiplyScalar((1 + (WORN.pale - 1) * t * (0.7 + 0.6 * hash(i, k))) * (1 + (WORN.edge - 1) * end)).lerp(dust, near * (0.25 + 0.5 * t) * (0.6 + 0.4 * hash(i + 3, k))); col.push(c.r, c.g, c.b);
      }
      if (k > 1) { const a0 = n + 2 * (k - 2); idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); }
    }
    c.copy(plain);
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

/** The logs along a deck's two sides, in lengths a tree has, each a little bent and thinner to one end, their sawn ends pale. */
export function logs(outline: readonly number[][], top: number): THREE.BufferGeometry | null {
  const way = run(outline); if (!way) return null;
  const { s0, s1, c0, c1 } = way, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const put = (s: number, y: number, w: number, u: number, v: number, t: number): number => { const [px, pz] = place(way, s, w); pos.push(px, y, pz); uv.push(u, v); col.push(t * LOG.tone[0], t * LOG.tone[1], t * LOG.tone[2]); return pos.length / 3 - 1; };
  const tri = (a: number, b: number, c: number) => idx.push(a, c, b);
  for (const [w, out] of [[c0, -1], [c1, 1]]) {
    const from = s0 - LOG.on, L = s1 - s0 + 2 * LOG.on, n = Math.ceil(L / LOG.most);
    // (the joints lie off the middle, which is over the water)
    const cut = (i: number): number => from + L * (i <= 0 ? 0 : i >= n ? 1 : (i + (hash(w, s0) < 0.5 ? -0.3 : 0.3)) / n);
    for (let i = 0; i < n; i++) {
      const seed = hash(s0 + i * 5.3, w), a = cut(i) + (i ? 0.03 : -0.4 * seed), b = cut(i + 1) - (i < n - 1 ? 0.03 : -0.4 * seed), thick = seed < 0.5 ? [1.08, 0.88] : [0.88, 1.08];
      const steps = Math.max(4, Math.round((b - a) / 1.6)), row = Math.floor(seed * BOARD.rows), rings: number[][] = [];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, r = LOG.r * (thick[0] + (thick[1] - thick[0]) * t) * (0.96 + 0.08 * hash(k, seed * 9)), bow = Math.sin(t * Math.PI) * (seed - 0.5) * 0.24, cw = w + out * LOG.out + bow, cy = top - LOG.down;
        rings.push(Array.from({ length: LOG.sides + 1 }, (_, j) => { const q = (j / LOG.sides) * Math.PI * 2, f = j / LOG.sides; return put(a + (b - a) * t, cy + Math.sin(q) * r, cw + Math.cos(q) * r, (a + (b - a) * t) / (BOARD.u * 6), (row + 0.14 + 0.72 * Math.abs(2 * f - 1)) / BOARD.rows, 0.5 + 0.55 * Math.max(-0.4, Math.sin(q))); }));
      }
      for (let k = 0; k < steps; k++) for (let j = 0; j < LOG.sides; j++) { const [p, q, x, z] = [rings[k][j], rings[k][j + 1], rings[k + 1][j], rings[k + 1][j + 1]]; tri(p, q, x); tri(q, z, x); }
      for (const [ring, end] of [[rings[0], -1], [rings[steps], 1]] as const) {
        const cap = ring.map((k) => { const [x, z] = [pos[k * 3], pos[k * 3 + 2]]; return put(x * way.ux + z * way.uy, pos[k * 3 + 1], z * way.ux - x * way.uy, uv[k * 2], uv[k * 2 + 1], 1.3); });
        for (let j = 1; j < LOG.sides - 1; j++) end < 0 ? tri(cap[0], cap[j + 1], cap[j]) : tri(cap[0], cap[j], cap[j + 1]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The stones heaped at the four ends of a deck's logs (`h`, the deck's height in m), only where `open` says there is ground for them. */
export function footings(outline: readonly number[][], h: number, open: (x: number, y: number) => boolean): Scree[] {
  const way = run(outline); if (!way) return [];
  const { s0, s1, c0, c1 } = way, all: Scree[] = [];
  for (const [w, out] of [[c0, -1], [c1, 1]]) for (const [s, end] of [[s0, -1], [s1, 1]]) for (let i = 0; i < FOOT.n; i++) {
    const seed = hash(s + i * 3.7, w), q = s + end * (LOG.on - 0.2 - i * 0.62) + (seed - 0.5) * 0.3, z = w + out * (FOOT.off + 0.3 * hash(i, s)), [x, y] = place(way, q, z);
    // (right beside the deck the ground never counts as open: asked a step out, and a step on past the deck's end)
    if ([[q, w + out * 2], [q + end, w + out * 1.4]].every(([along, over]) => open(...place(way, along, over)))) all.push({ x, y, h, r: FOOT.r[0] + (FOOT.r[1] - FOOT.r[0]) * hash(seed * 31, i), seed });
  }
  return all;
}
