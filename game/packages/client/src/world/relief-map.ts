/** The drawn ground's height over its level floors, as relief.ts last worked it out; apart from it so the ground's own code can read it. */
/** `near`: 0 out in the meadow, 1 near where people walk (cut to SLACK_ROAD), 2 well inside that, where every floor's corners are. */
import { hasSlopes, lieOver, slopesNow, withSlopes } from './slopes';
export interface ReliefMap { /** each cell's floor, m (the ground map's) */ top?: Float32Array; nx: number; ny: number; x0: number; y0: number; cell: number; h: Float32Array; near?: Uint8Array }
let R: ReliefMap | null = null;
export const setRelief = (r: ReliefMap | null): void => { R = r; };
export const reliefNow = (): ReliefMap | null => R;
/** reliefAt as it is now, for a scene that stays up while the next one is being built over these. */
export function holdRelief(): typeof reliefAt { const r = R, l = slopesNow(); return (x, z, y) => { const now = R; R = r; try { return withSlopes(l, () => reliefAt(x, z, y)); } finally { R = now; } }; }
/** The level floor's height at (x, z), u. */
const floorAt = (r: ReliefMap, x: number, z: number): number => { const i = Math.floor((x - r.x0) / r.cell), j = Math.floor((z - r.y0) / r.cell); return i >= 0 && j >= 0 && i < r.nx && j < r.ny ? r.top![j * r.nx + i] / 0.6 : NaN; };
/** How far the drawn ground lies over its level floor at (x, z), u. Where shelves meet in a slope, over the floor nearest to the height `y`; without it, over the floor at that spot. */
export function reliefAt(x: number, z: number, y?: number): number {
  if (!R) return 0;
  let up = 0;
  if (hasSlopes()) { const f = y ?? floorAt(R, x, z); if (Number.isFinite(f)) up = lieOver(x, z, f); }
  return up + swellAt(R, x, z);
}
/** How far the drawn ground at (x, z) lies over a level floor at height `y` (u) that it may have left: across a slope from there, all of the slope. */
export function riseFrom(x: number, z: number, y: number): number {
  if (!R || !hasSlopes()) return reliefAt(x, z);
  const f = floorAt(R, x, z);
  return Number.isFinite(f) ? f + reliefAt(x, z, f) - y : reliefAt(x, z);
}
/** riseFrom the drawn ground's floor at (atX, atZ). */
export const riseBetween = (x: number, z: number, atX: number, atZ: number): number => { const f = R && hasSlopes() ? floorAt(R, atX, atZ) : 0; return riseFrom(x, z, Number.isFinite(f) ? f : 0); };
function swellAt(R: ReliefMap, x: number, z: number): number {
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
/** Leave a piece where it is when the land is bent (relief.ts): water, and what stands in it. Where only dry corners are near, as under a bridge or behind a bank, it was lifted to the ground's height and lay there as a sheet. */
export function still<T extends { traverse(f: (o: { userData: Record<string, unknown> }) => void): void }>(o: T): T { o.traverse((c) => { c.userData.still = true; }); return o; }
