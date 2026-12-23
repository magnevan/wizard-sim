/**
 * A low bank: a lawn standing less than a cliff's drop (compile.py CLIFF_MIN) over water. No cliff stands there, so the
 * lawn's side is earth down to the water (kit-render.ts sides()), and boulders lie along the waterline in loose groups,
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
export const BANK = { every: 1.15, share: 0.72, r: [0.32, 0.95] as [number, number], out: [0.05, 0.75] as [number, number], clear: 2.4 };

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
