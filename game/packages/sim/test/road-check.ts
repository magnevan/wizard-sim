/** What is wrong with a generated road, for trip.test.ts and for the lands dealt when the game is published (scripts/deal-lands.mjs). */
import { STOPS, markerOf, stopsNow, type World } from '../src';
import { wayTo } from '../src/nav';

/** The markers its stops name that it hasn't got, and the stretches nobody can walk: end to end, up to everybody on it, and into its clearings. */
export function roadFaults(w: World): string[] {
  const b = w.bodies, here = stopsNow(w).map((q) => STOPS[q.k]), end = here.find((s) => s.out === 'villager'), faults: string[] = [], legs: [string, string][] = [];
  if (!end) return ['it has no end'];
  const at = (id: string): [number, number] => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
  const run = (name: string): string[] => { const out: string[] = []; while (markerOf(w.def, `${name}-${out.length}`)) out.push(`${name}-${out.length}`); return out; };
  /** Follows the way from one marker to another in half-u steps: how far from it that ends. */
  const reach = (from: string, to: string): number => {
    const [gx, gy] = at(to);
    [b.x[0], b.y[0]] = at(from);
    for (let n = 0; n < 900; n++) {
      const [tx, ty] = wayTo(w, 0, gx, gy), dx = tx - b.x[0], dy = ty - b.y[0], d = Math.hypot(dx, dy);
      if (d < 0.05) break;
      const k = Math.min(1, 0.5 / d);
      b.x[0] += dx * k; b.y[0] += dy * k;
    }
    return Math.hypot(b.x[0] - gx, b.y[0] - gy);
  };
  const ways = run('way');
  for (const line of [ways, run('track')]) for (let n = 1; n < line.length; n++) legs.push([line[n - 1], line[n]]);
  legs.push([ways.at(-1)!, end.at]);
  for (const s of here) {
    const ids = [`before-${s.id}`, s.at, ...[...s.who, ...s.more, ...(s.with ?? [])].map((p) => p[0]), ...s.crews.flatMap((c) => [...(c.comes ?? []), ...(c.walks ? run(c.walks) : [])]), ...(s.runner ? [s.runner.to] : []), ...(s.out ? run(s.out) : [])];
    for (const id of new Set(ids)) if (!markerOf(w.def, id)) faults.push(`${s.id} has no ${id}`); else if (id !== s.at) legs.push([`before-${s.id}`, id]);
  }
  for (const name of ['lamp', 'folk', 'shade']) for (const id of run(name)) legs.push(['town', id]);
  // (the clearings beside the road: each from the stretch of road nearest to it)
  const glades = run('glade'), far = (a: string, c: string): number => { const [x, y] = at(a), [u, v] = at(c); return Math.hypot(x - u, y - v); };
  if (glades.length < 2) faults.push('fewer than two clearings');
  for (const id of glades) legs.push([ways.reduce((a, c) => (far(a, id) < far(c, id) ? a : c)), id]);
  for (const [from, to] of legs) if (markerOf(w.def, from) && !(reach(from, to) < 1)) faults.push(`no way from ${from} to ${to}`);
  return faults;
}
