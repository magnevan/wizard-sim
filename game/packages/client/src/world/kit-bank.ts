/**
 * A low bank: a lawn standing less than a cliff's drop (compile.py CLIFF_MIN) over water. No cliff stands there, so the
 * lawn's side is lumpy earth falling to the water (bankSide), and boulders lie along the waterline in loose groups,
 * the fallen stones of a cliff's foot (kit-scree.ts). Drawing only: they lie in the water, where nobody walks.
 * why: code/2026-12-23-low-banks
 */
import type { Scree } from './kit-ground';

/** m: a drop under this is a low bank (compile.py CLIFF_MIN: from there on it's a cliff). */
export const BANK_MAX = 2;
/**
 * The boulders: how far apart (u) the places along the waterline are; the share of them that hold a stone where a
 * group is; the stones' radius (u), least and most; how far out into the water (u); and how clear (u) of paving and
 * bridges they keep.
 */
export const BANK = { every: 1.15, share: 0.72, r: [0.32, 0.95] as [number, number], out: [0.45, 1.25] as [number, number], clear: 1.5 };

type Ring = number[][];
export type BankFloor = { h: number; mat: string; polys: Ring[][] };

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const inRing = (r: Ring, x: number, y: number): boolean => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
  return on;
};
const onFloor = (f: BankFloor, x: number, y: number): boolean => f.polys.some(([outer, ...holes]) => inRing(outer, x, y) && !holes.some((h) => inRing(h, x, y)));

/** The boulders along every low bank of the scene; `lawn` says which floors are lawns. */
export function bankStones(floors: readonly BankFloor[], lawn: (mat: string) => boolean): Scree[] {
  const out: Scree[] = [], lawns = floors.filter((f) => lawn(f.mat)), hard = floors.filter((f) => f.mat !== 'water' && !lawn(f.mat));
  for (const w of floors) if (w.mat === 'water') for (const ring of w.polys.flat()) {
    const over = lawns.filter((f) => f.h - w.h > 0.35 && f.h - w.h < BANK_MAX);
    if (!over.length) continue;
    let along = 0;   // u walked round the ring, for the next place
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, by - ay);
      if (len < 1e-6) continue;
      const dx = (bx - ax) / len, dy = (by - ay) / len;
      for (; along < len; along += BANK.every) {
        const px = ax + dx * along, py = ay + dy * along, side = onFloor(w, px - dy * 0.1, py + dx * 0.1) ? 1 : -1, nx = -dy * side, ny = dx * side;   // n: out over the water
        // in groups: a slow wave along the bank says where they gather
        const group = 0.5 + 0.5 * Math.sin(px * 0.43 + 1.9 * Math.sin(py * 0.31));
        if (hash(px, py) > BANK.share * (0.25 + 0.75 * group)) continue;
        if (!over.some((f) => onFloor(f, px - nx * 0.3, py - ny * 0.3))) continue;
        const near = [0, 1, 2, 3, 4, 5, 6, 7].some((k) => { const a = (k * Math.PI) / 4, x = px + Math.cos(a) * BANK.clear, y = py + Math.sin(a) * BANK.clear; return hard.some((f) => onFloor(f, x, y)); });
        if (near) continue;
        const big = hash(py, px + 3.1), r = BANK.r[0] + (BANK.r[1] - BANK.r[0]) * big * big * (0.5 + 0.5 * group), o = BANK.out[0] + (BANK.out[1] - BANK.out[0]) * hash(px + 7.7, py);
        out.push({ x: px + nx * o, y: py + ny * o, h: w.h, r, seed: hash(px + 1.3, py + 9.1) });
      }
      along -= len;
    }
  }
  return out;
}

/** The bank's earth: how far out (u) its foot stands from the lawn's edge, how rough it is (u), and how finely it is cut (u along, rows down). */
export const SLOPE = { out: 0.95, rough: 0.34, along: 0.8, rows: 4 };
/** Smooth noise 0..1 over the plan and the height. */
const lumps = (x: number, y: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k);
  const at = (a: number, b: number, c: number) => hash(i + a + (k + c) * 17.3, j + b), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
};
/**
 * A low bank's side: earth falling away from the lawn's edge to a foot out in the water, lumpy, its corners rounded by
 * the slope. `rings`: a floor's outline and its holes; `top` and `bottom` in three's y. An edge `skip` answers for draws nothing; one that `walled`
 * answers for has a wall, a kerb or steps of its own in front of it, so its side stays upright behind them.
 */
type Along = (ax: number, ay: number, bx: number, by: number) => boolean;
export function bankSide(rings: readonly Ring[], top: number, bottom: number, skip: Along, walled: Along): { pos: number[]; index: number[]; soil: number[] } {
  const pos: number[] = [], index: number[] = [], soil: number[] = [], drop = top - bottom, R = SLOPE.rows;
  const inside = (x: number, y: number) => rings.reduce((on, r) => on !== inRing(r, x, y), false);
  for (const ring of rings) {
    const n = ring.length, dir = ring.map(([ax, ay], i): [number, number] | null => {
      const [bx, by] = ring[(i + 1) % n], l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-6) return null;
      const nx = -(by - ay) / l, ny = (bx - ax) / l, s = inside((ax + bx) / 2 + nx * 0.02, (ay + by) / 2 + ny * 0.02) ? -1 : 1;
      return [nx * s, ny * s];
    });
    // at a corner the slope faces between its two edges
    const corner = (i: number): [number, number] => {
      const a = dir[(i + n - 1) % n] ?? dir[i], b = dir[i] ?? a; if (!a || !b) return [0, 0];
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
    };
    // how far the slope may lean out at each corner: not at all beside a wall
    const stiff = ring.map(([ax, ay], i) => walled(ax, ay, ...(ring[(i + 1) % n] as [number, number]))), lean = ring.map((_, i) => (stiff[i] || stiff[(i + n - 1) % n] ? 0 : 1));
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % n], len = Math.hypot(bx - ax, by - ay);
      if (len < 1e-6 || skip(ax, ay, bx, by)) continue;
      const c0 = corner(i), c1 = corner((i + 1) % n), cuts = Math.max(1, Math.ceil(len / SLOPE.along)), base = pos.length / 3;
      for (let k = 0; k <= cuts; k++) {
        const t = k / cuts, px = ax + (bx - ax) * t, py = ay + (by - ay) * t, dx = c0[0] + (c1[0] - c0[0]) * t, dy = c0[1] + (c1[1] - c0[1]) * t;
        // (an edge with a wall at one end eases out of it; one between two walls, still open itself, leans in its middle)
        const free = stiff[i] ? 0 : Math.max(lean[i] * (1 - t) + lean[(i + 1) % n] * t, Math.sin(Math.PI * t) * 0.6);
        for (let j = 0; j <= R; j++) {
          const d = j / R, o = free * (SLOPE.out * d ** 1.4 + (lumps(px * 0.9, py * 0.9, d * 3) - 0.35) * SLOPE.rough * Math.min(1, d * 2));
          pos.push(px + dx * Math.max(0, o), top - drop * d, py + dy * Math.max(0, o)); soil.push(1.1 + 0.9 * d);
        }
      }
      const out = dir[i]!, turn = (bx - ax) * out[1] - (by - ay) * out[0] > 0;   // so its faces look out over the water
      for (let k = 0; k < cuts; k++) for (let j = 0; j < R; j++) {
        const a = base + k * (R + 1) + j, b = a + R + 1;
        if (turn) index.push(a, a + 1, b, b, a + 1, b + 1); else index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  return { pos, index, soil };
}
