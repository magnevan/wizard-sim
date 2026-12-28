/**
 * White stones, and now and then a flint, where the turf ends along a chalk land's worn ways, two or three together: where
 * they lie, and nothing else (kit-render.ts cuts them). Only to look at.
 * why: design/2026-12-28-chalk-worn-by-feet
 */
/** Where a clump may lie, by the cell q of the ground's map. */
export interface TurfEdge { nx: number; ny: number; /** u */ cell: number; /** unworn grass */ turf: (q: number) => boolean; /** trodden bare */ worn: (q: number) => boolean; /** a stone may lie here: asked of its middle and a little past its four sides */ free: (q: number) => boolean }
/** One stone: its middle (u from the map's corner), its cell, half its length (u). */
export interface TurfStone { x: number; y: number; q: number; r: number; flint: boolean; seed: number }
/** u from one possible clump to the next, how many of those there are, how likely a clump's later stones are flint, half a stone's least and most length (u). */
export const TURF_STONES = { apart: 5, clump: 0.36, flint: 0.32, half: [0.28, 0.62] };

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const BESIDE = [[2, 0], [-2, 0], [0, 2], [0, -2]];

export function turfStones({ nx, ny, cell, turf, worn, free }: TurfEdge): TurfStone[] {
  const step = Math.round(TURF_STONES.apart / cell), [least, most] = TURF_STONES.half, all: TurfStone[] = [];
  const at = (i: number, j: number): number => (i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i);
  const edge = (i: number, j: number): boolean => { const q = at(i, j); return q >= 0 && turf(q) && BESIDE.some(([a, b]) => { const o = at(i + a, j + b); return o >= 0 && worn(o); }); };
  for (let j = 0; j < ny; j += step) for (let i = 0; i < nx; i += step) {
    if (hash(i * 0.37, j * 0.53) > TURF_STONES.clump) continue;
    // (the square's first cell at an edge, looked for from a corner of its own)
    const a0 = Math.floor(hash(i, j + 0.5) * step), b0 = Math.floor(hash(i + 0.5, j) * step);
    let n = 0; const col = (): number => i + ((a0 + n) % step), row = (): number => j + ((b0 + Math.floor(n / step)) % step);
    while (n < step * step && !edge(col(), row())) n++;
    if (n === step * step) continue;
    const x0 = (col() + 0.5) * cell, y0 = (row() + 0.5) * cell, seed = hash(col(), row()) * 997;
    let k = 0; const h = (): number => hash(seed + ++k * 3.7, k * 1.9);
    for (let s = 0, turn = h() * 6.28, many = 1 + Math.floor(h() * 3.2); s < many; s++, turn += 1.6 + h() * 1.6) {
      const flint = s > 0 && h() < TURF_STONES.flint, r = (least + (most - least) * h()) * (s ? 0.75 : 1) * (flint ? 0.7 : 1), out = s ? 0.5 + 0.45 * h() : 0;
      const x = x0 + Math.cos(turn) * out, y = y0 + Math.sin(turn) * out * 0.8, q = at(Math.floor(x / cell), Math.floor(y / cell));
      if (q >= 0 && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => { const o = at(Math.floor((x + a * r * 1.5) / cell), Math.floor((y + b * r * 1.5) / cell)); return o >= 0 && free(o); })) all.push({ x, y, q, r, flint, seed: seed + s * 13.1 });
    }
  }
  return all;
}
