/**
 * Where Bo the carter stands on the lamps' land, and the stretch of road he wants to be walked along (carter.ts): found from the land's own
 * road markers as it is loaded, and added to them, so lands dealt before he was thought of have him too. why: design/2026-12-29-the-lamps
 */
import { len } from './geom';
import type { MarkerDef, RoomDef } from './room';

export const CARTER_ROAD = {
  /** u of road he goes, u it keeps from every stop, and u that he stands from the middle of the road. */
  long: 96, clear: 37, off: 1.5,
  /** u beside the road that somebody who falls on the way gets up at, before it and behind it. */
  ends: 20,
} as const;
const R = CARTER_ROAD, far = (a: MarkerDef, b: MarkerDef): number => len(a.x - b.x, a.y - b.y);
/** What of a land isn't somewhere to keep away from: its roads, and where the party gets up beside a stop. */
export const PASSED = /^(road|before|behind|way|track)-|-\d+$/;

export function withCarter(def: RoomDef): RoomDef {
  if (!def.markers.some((m) => m.id === 'tale-lamps')) return def;
  const by: Readonly<Record<string, MarkerDef | undefined>> = Object.fromEntries(def.markers.map((m) => [m.id, m])), { stag } = by;
  if (!stag || by.bo) return def;
  const stops = def.markers.filter((m) => !PASSED.test(m.id)), roads: MarkerDef[][] = [];
  for (let r = 0; by[`road-${r}-0`]; r++) { const all: MarkerDef[] = []; for (let n = 0; by[`road-${r}-${n}`]; n++) all.push(by[`road-${r}-${n}`]!); roads.push(all); }
  // (a road that only leads off the land: nobody comes by)
  const spur = (p: readonly MarkerDef[]): boolean => [p[0], p[p.length - 1]].some((e) => !roads.some((q) => q !== p && q.some((m) => far(m, e) < 6)));
  let best: MarkerDef[] | undefined, least = Infinity;
  for (const road of roads) for (const p of [road, [...road].reverse()]) for (let n = 0; n < p.length; n++) {
    const run: MarkerDef[] = [];
    for (let k = n, l = 0; k < p.length && l < R.long && stops.every((s) => far(s, p[k]) > R.clear); k++) { run.push(p[k]); if (k > n) l += far(p[k - 1], p[k]); }
    const l = run.reduce((s, m, k) => s + (k ? far(run[k - 1], m) : 0), 0), end = run[run.length - 1];
    // (near the old stones, and toward them: it is dark by then, and it is the way the party goes)
    const how = l < R.long * 0.9 || far(end, stag) > far(run[0], stag) ? Infinity : far(run[0], stag) + (spur(road) ? 1000 : 0);
    if (how < least) { least = how; best = run; }
  }
  if (!best) return def;
  const [a, b] = best, e = best[best.length - 1], z = best[best.length - 2], d = far(a, b) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, up = ux > 0 ? 1 : -1;
  const put = (id: string, x: number, y: number): MarkerDef => ({ id, x, y }), more = [put('bo', a.x, a.y), put('bo-0', a.x + uy * up * R.off, a.y - ux * up * R.off), ...best.map((m, n) => put(`bo-way-${n}`, m.x, m.y)), put('bo-there', e.x, e.y)];
  const l = far(z, e) || 1, vx = (e.x - z.x) / l, vy = (e.y - z.y) / l;
  more.push(put('bo-there-0', e.x + vx * 1.9, e.y + vy * 1.9));
  for (const id of ['calm-bo', 'calm-bo-there']) more.push(put(`before-${id}`, a.x, a.y), put(`behind-${id}`, e.x, e.y));
  return { ...def, markers: [...def.markers, ...more] };
}
