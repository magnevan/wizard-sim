/**
 * The ways of the night the stag was shot (night-echoes.ts), found from the lamps' land's own road markers as it is loaded and added to them,
 * so lands dealt before they were thought of have them too. why: design/2026-12-29-the-lamps
 */
import { len } from './geom';
import type { MarkerDef, RoomDef } from './room';

export const ECHO = {
  /** s from one round to the next. */
  round: 40,
  /** The stag: u/s it walks, s it walks for, s it lies there, and s after that it is gone. */
  walks: 2.6, comes: 10, lies: 5, fades: 2,
  /** The hunter: u to the side of where the stag stands, and u past it. */
  across: 6.5, past: 6.4,
  /** s: from when he is there, raises it, and goes. He shoots as the stag stands. */
  hunter: 3, aims: 6, gone: 15,
  /** The goblins: s from when they come out of the door, u/s, u the second is behind the first and the innkeeper behind him; u at either end of the way that they fade in and out over. */
  leave: 18, runs: 5, second: 3.2, keeper: 7.5, ends: 9,
  /** u from the camp's fire at which they are lost to sight. */
  stops: 26,
  /** The one that is left over once the story has ended: u/s it walks, s from its being gone to its setting out again, u at either end that it fades over. */
  last: 1.8, rests: 20, thins: 5,
  /** u round the town in which there is none of it until its fight is won; it fades out over `ends` before that. */
  town: 45,
} as const;

export const far = (a: MarkerDef, b: MarkerDef): number => len(a.x - b.x, a.y - b.y);

/** The land's roads and lanes, each as the markers along it. */
export function roadsOf(def: RoomDef): MarkerDef[][] {
  const by: Readonly<Record<string, MarkerDef | undefined>> = Object.fromEntries(def.markers.map((m) => [m.id, m])), roads: MarkerDef[][] = [];
  for (const kind of ['road', 'lane']) for (let r = 0; by[`${kind}-${r}-0`]; r++) { const all: MarkerDef[] = []; for (let n = 0; by[`${kind}-${r}-${n}`]; n++) all.push(by[`${kind}-${r}-${n}`]!); roads.push(all); }
  return roads;
}
/** The shortest way along the land's roads between what is nearest to `a` and to `b`. */
export function along(roads: readonly MarkerDef[][], a: MarkerDef, b: MarkerDef): MarkerDef[] {
  const all = roads.flat(), of = roads.flatMap((r, k) => r.map(() => k)), ends = roads.flatMap((r) => r.map((_, n) => n === 0 || n === r.length - 1));
  if (!all.length) return [];
  const nearest = (m: MarkerDef): number => all.reduce((best, q, n) => (far(q, m) < far(all[best], m) ? n : best), 0), from = nearest(a), to = nearest(b);
  const dist = all.map(() => Infinity), back = all.map(() => -1), done = all.map(() => false);
  dist[from] = 0;
  for (;;) {
    let n = -1;
    for (let q = 0; q < all.length; q++) if (!done[q] && dist[q] < Infinity && (n < 0 || dist[q] < dist[n])) n = q;
    if (n < 0 || n === to) break;
    done[n] = true;
    for (let q = 0; q < all.length; q++) {
      if (done[q]) continue;
      // (along one road, or over to another where either of them ends)
      const d = far(all[n], all[q]), on = of[n] === of[q] ? Math.abs(n - q) === 1 : (ends[n] || ends[q]) && d < 6;
      if (on && dist[n] + d < dist[q]) { dist[q] = dist[n] + d; back[q] = n; }
    }
  }
  if (dist[to] === Infinity) return [];
  const way: MarkerDef[] = [];
  for (let n = to; n >= 0; n = back[n]) way.unshift(all[n]);
  return way;
}
/** The last `l` u of a way, or its first ones. */
function part(way: readonly MarkerDef[], l: number): MarkerDef[] {
  const out = [way[0]];
  for (let n = 1, gone = 0; n < way.length; n++) {
    const d = far(way[n - 1], way[n]);
    if (gone + d >= l) { const k = (l - gone) / (d || 1); out.push({ id: '', x: way[n - 1].x + (way[n].x - way[n - 1].x) * k, y: way[n - 1].y + (way[n].y - way[n - 1].y) * k }); break; }
    gone += d; out.push(way[n]);
  }
  return out;
}
/** A lamps land with the ways of that night on it: `echo-run-<n>` from the inn's door to the camp, `echo-stag-<n>` into the street, `echo-last-<n>` from the town off the land. */
export function withEchoes(def: RoomDef): RoomDef {
  const by: Readonly<Record<string, MarkerDef | undefined>> = Object.fromEntries(def.markers.map((m) => [m.id, m])), { town, fire, inn } = by;
  if (!by['tale-lamps'] || !town || !fire || !inn || by['echo-run-0']) return def;
  const roads = roadsOf(def);
  const out = along(roads, inn, fire).filter((m) => far(m, fire) > ECHO.stops);
  if (out.length < 3) return def;
  // it came from the other way: whichever end of the street the goblins didn't run to
  const enters = [by['before-town'], by['behind-town']].filter((m) => !!m).map((m) => along(roads, town, m)).filter((p) => p.length > 1 && far(p[p.length - 1], town) > 20);
  const other = enters.sort((a, b) => far(b[b.length - 1], out[Math.min(3, out.length - 1)]) - far(a[a.length - 1], out[Math.min(3, out.length - 1)]))[0];
  // the way out of the town by which one of them leaves in the end: the shortest to a road off the land
  const long = (way: readonly MarkerDef[]): number => way.reduce((s, m, k) => s + (k ? far(way[k - 1], m) : 0), 0);
  const off = def.markers.filter((m) => /^onward-\d+$/.test(m.id)).map((m) => along(roads, town, m)).filter((p) => p.length > 1).sort((a, b) => long(a) - long(b))[0];
  const named = (id: string, way: readonly MarkerDef[]): MarkerDef[] => way.map((m, n) => ({ id: `${id}-${n}`, x: m.x, y: m.y }));
  return { ...def, markers: [...def.markers, ...named('echo-run', [inn, ...out]), ...(other ? named('echo-stag', part([town, ...other.slice(1)], ECHO.walks * ECHO.comes).reverse()) : []), ...(off ? named('echo-last', off) : [])] };
}
