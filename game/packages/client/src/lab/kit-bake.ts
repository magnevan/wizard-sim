/**
 * A compiled scene's bake (tools/kit/bake.py, run by compile.py): its floors' height grid and its water's shore fields,
 * so a load reads them instead of computing them. The map editor's live compiles carry none; the callers then compute
 * the same things themselves. test/kit-bake.test.ts checks the committed bakes against the TypeScript.
 * why: code/2026-12-05-baked-ground
 */

/** The floors' heights: every `step` u over the scene, nx by ny points row-major by y; `runs` pairs [index into hs + 1 (0: none), count]. */
export interface BakedHeights { step: number; nx: number; ny: number; hs: number[]; runs: number[] }
/** A body of water's shore field (kit-water.ts shoreField): W by H cells, its R and G channels as run-length pairs [value, count]. */
export interface BakedShore { W: number; H: number; r: number[]; g: number[] }
export interface KitBake { heights: BakedHeights; shore: Record<string, BakedShore> }

/** Expand run-length pairs into `out`, every `stride`-th entry from `at`. */
function unrun(runs: number[], out: Uint8Array | Float64Array, map: (v: number) => number, stride = 1, at = 0): void {
  let k = at;
  for (let i = 0; i < runs.length; i += 2) {
    const v = map(runs[i]);
    for (let n = runs[i + 1]; n > 0; n--, k += stride) out[k] = v;
  }
}

/** A shore field as kit-water.ts's shoreField returns it (R and G interleaved). */
export function shoreFromBake(b: BakedShore): { data: Uint8Array; W: number; H: number } {
  const data = new Uint8Array(b.W * b.H * 2);
  unrun(b.r, data, (v) => v, 2, 0);
  unrun(b.g, data, (v) => v, 2, 1);
  return { data, W: b.W, H: b.H };
}

/** The floors' height grid in three's y (u, through `yOf`), NaN where there is no floor; read with heightIn. */
export function heightGrid(b: BakedHeights, yOf: (m: number) => number): { grid: Float64Array; nx: number; ny: number; step: number } {
  const ys = [NaN, ...b.hs.map(yOf)], grid = new Float64Array(b.nx * b.ny);
  unrun(b.runs, grid, (v) => ys[v]);
  return { grid, nx: b.nx, ny: b.ny, step: b.step };
}

/** The grid's height at point (x, z) (rounded to its step), NaN off it or off every floor. */
export function heightIn(g: { grid: Float64Array; nx: number; ny: number; step: number }, x: number, z: number): number {
  const i = Math.round(x / g.step), j = Math.round(z / g.step);
  return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? NaN : g.grid[j * g.nx + i];
}
