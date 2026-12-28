/**
 * Water that lies high over the dry ground beside it (a river's last stretch before a tall fall, with the land stepping down along it): the compiler
 * gives a drop's edge to the ground on top of it, and here that is water, so nobody draws what holds it in. These are those edges as cliff faces.
 */
interface WallFloor { mat: string; h: number; polys: number[][][][] }
export interface WaterWall { p: 'cliff.face'; x: number; y: number; pts: number[][]; h: number; low: number; rot: number; inset: 1; closed: boolean; src: string }

/** m: `least`, the smallest drop that gets rock (as the compiler's CLIFF_MIN: less is a bank); `rim`, how far the rock's top stands over the water. */
export const WATER_WALL = { least: 2, rim: 0.3 };

const at = (p: number[]): string => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
const way = (a: number[], b: number[]): string => `${at(a)};${at(b)}`;
const turns = (ring: number[][]): number => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0);

/** One face for each unbroken run of such edge over ground of one height, the ground on its right. `built(a, b)`: something stands on that edge already. */
export function waterWalls(floors: readonly WallFloor[], built: (a: number[], b: number[]) => boolean): WaterWall[] {
  const dry = new Map<string, number>();
  for (const f of floors) if (f.mat !== 'water' && f.mat !== 'hidden') for (const poly of f.polys) for (const ring of poly) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    for (const k of [way(a, b), way(b, a)]) dry.set(k, Math.max(dry.get(k) ?? -Infinity, f.h));
  });
  const out: WaterWall[] = [];
  for (const f of floors) if (f.mat === 'water') for (const poly of f.polys) poly.forEach((ring, hole) => {
    // (walked with the water on the left)
    const line = turns(ring) > 0 === (hole === 0) ? [...ring].reverse() : ring, n = line.length;
    const low = line.map((a, i) => { const b = line[(i + 1) % n], h = dry.get(way(a, b)); return h !== undefined && f.h - h >= WATER_WALL.least && !built(a, b) ? h : null; });
    const first = low.findIndex((h, i) => h !== low[(i + n - 1) % n]), start = Math.max(0, first);
    for (let k = 0; k < n;) {
      const i = (start + k) % n, h = low[i];
      let long = 1;
      while (k + long < n && low[(i + long) % n] === h) long++;
      if (h !== null) {
        const pts = Array.from({ length: long + 1 }, (_, j) => [...line[(i + j) % n]]), half = long >> 1;
        // (all round a pond in two faces: a line that ends where it starts has no straights to lay rock along, kit-cliff.ts)
        for (const run of first < 0 ? [pts.slice(0, half + 1), pts.slice(half)] : [pts]) out.push({ p: 'cliff.face', x: run[0][0], y: run[0][1], pts: run, h: f.h + WATER_WALL.rim, low: h, rot: 0, inset: 1, closed: false, src: 'water-wall' });
      }
      k += long;
    }
  });
  return out;
}
