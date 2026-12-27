/** The drawn ground's height over its level floors, as relief.ts last worked it out; apart from it so the ground's own code can read it. */
/** `near`: 0 out in the meadow, 1 near where people walk (cut to SLACK_ROAD), 2 well inside that, where every floor's corners are. */
export interface ReliefMap { nx: number; ny: number; x0: number; y0: number; cell: number; h: Float32Array; near?: Uint8Array }
let R: ReliefMap | null = null;
export const setRelief = (r: ReliefMap | null): void => { R = r; };
export const reliefNow = (): ReliefMap | null => R;
/** How far the drawn ground lies over its level floor at (x, z), u. */
export function reliefAt(x: number, z: number): number {
  if (!R) return 0;
  const fx = (x - R.x0) / R.cell - 0.5, fy = (z - R.y0) / R.cell - 0.5, i = Math.floor(fx), j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= R.nx - 1 || j >= R.ny - 1) return 0;
  const u = fx - i, v = fy - j, q = j * R.nx + i, h = R.h;
  return (h[q] * (1 - u) + h[q + 1] * u) * (1 - v) + (h[q + R.nx] * (1 - u) + h[q + R.nx + 1] * u) * v;
}
/** u: how far a floor's drawn sheet may miss the ground's true height, out in the meadow and near where people walk (relief.ts). */
export const SLACK = 0.18, SLACK_ROAD = 0.07;
/** u: what the sheet laid there misses the ground by itself, between its own corners. */
const OWN = 0.05;
/** ReliefMap's `near` at (x, z). */
export function nearAt(x: number, z: number): number {
  if (!R?.near) return 0;
  const i = Math.floor((x - R.x0) / R.cell), j = Math.floor((z - R.y0) / R.cell);
  return i >= 0 && j >= 0 && i < R.nx && j < R.ny ? R.near[j * R.nx + i] : 0;
}
/** How far (u) something laid on the drawn ground at (x, z) is held off it so that the two never cross: nothing where it lies level round about (paving, a building's foot). why: code/2026-12-27-foot-shade-on-bent-ground */
export const clearOf = (x: number, z: number): number => (R ? (nearAt(x, z) === 2 ? SLACK_ROAD + OWN : SLACK) * Math.min(1, 20 * Math.max(Math.abs(reliefAt(x, z)), Math.abs(reliefAt(x + 1, z)), Math.abs(reliefAt(x - 1, z)), Math.abs(reliefAt(x, z + 1)), Math.abs(reliefAt(x, z - 1)))) : 0);
