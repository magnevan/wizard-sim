/** What is wrong with a generated road, for trip.test.ts and for the lands dealt when the game is published (scripts/deal-lands.mjs). */
import { HUNTER, STOPS, TRIP, YOKE, isCalm, markerOf, stopsNow, yokeSite, type World, TARN } from '../src';
import { clearWay, wayTo } from '../src/nav';
import { castFor } from '../src/trip-stops';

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

/** What is wrong with a wide land, one with several ways through it: the markers its stops name that it hasn't got, and those nobody can walk to from the start. */
export function landFaults(w: World): string[] {
  const start = { x: w.bodies.x[0], y: w.bodies.y[0] }, STEP = 2, wide = 2048, seen = new Set<number>(), key = (i: number, j: number): number => (i + wide / 2) * wide + j + wide / 2, pt = (i: number, j: number): [number, number] => [start.x + i * STEP, start.y + j * STEP];
  const stack: [number, number][] = [[0, 0]];
  seen.add(key(0, 0));
  while (stack.length) {
    const [i, j] = stack.pop()!;
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has(key(i + a, j + c)) && clearWay(w, ...pt(i, j), ...pt(i + a, j + c))) { seen.add(key(i + a, j + c)); stack.push([i + a, j + c]); }
  }
  const faults: string[] = [], here = new Set(stopsNow(w).map((q) => q.id)), stops = castFor(w.def.id, (id) => !!markerOf(w.def, id)).filter((s) => here.has(s.id));
  const reached = (x: number, y: number): boolean => { const i = Math.round((x - start.x) / STEP), j = Math.round((y - start.y) / STEP); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (seen.has(key(i + a, j + c)) && clearWay(w, ...pt(i + a, j + c), x, y)) return true; return false; };
  const run = (name: string): string[] => { const out: string[] = []; while (markerOf(w.def, `${name}-${out.length}`)) out.push(`${name}-${out.length}`); return out; };
  // (Egil sits up in his tree: whoever talks to him stands beside the trunk)
  const besideTree = (m: { x: number; y: number }): boolean => [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, c]) => reached(m.x + a * (HUNTER.r + 1.2), m.y + c * (HUNTER.r + 1.2)));
  // (a village at peace is no stop to fight at, so it doesn't fill a land)
  const fights = stops.filter((s) => !isCalm(s)).length;
  if (fights < 7) faults.push(`only ${fights} stops with somebody to fight`);
  const tarn = markerOf(w.def, 'tarn') ?? markerOf(w.def, 'oldden'); // (on its ice, once somebody is near; on the beds in the old den's pool)
  const ids = [...run('way'), ...run('glade'), ...run('lamp'), ...run('shade'), ...stops.flatMap((s) => [`before-${s.id}`, s.at, ...[...s.who, ...s.more, ...(s.with ?? [])].map((p) => p[0]), ...s.crews.flatMap((c) => [...(c.comes ?? []), ...(c.walks ? run(c.walks) : [])]), ...(s.runner ? [s.runner.to] : []), ...(s.out ? run(s.out) : [])])];
  for (const id of new Set(ids)) { const m = markerOf(w.def, id); if (!m) faults.push(`no ${id}`); else if (!(id === 'egil-0' ? besideTree(m) : reached(m.x, m.y)) && !stops.some((s) => s.at === id) && !(tarn && Math.hypot(m.x - tarn.x, m.y - tarn.y) < TARN.r)) faults.push(`no way to ${id}`); }
  // (somebody fetched from far off comes when the fight is long over, or never)
  for (const s of stops) for (const id of new Set([...(s.runner ? [s.runner.to] : []), ...s.crews.flatMap((c) => c.comes ?? [])])) {
    const m = markerOf(w.def, id), mid = markerOf(w.def, s.at)!, d = m ? Math.hypot(m.x - mid.x, m.y - mid.y) : 0;
    if (d > TRIP.arrives.most) faults.push(`${s.id} fetches somebody from ${id}, ${Math.round(d)} u away`);
  }
  // (where the ox is fought for he goes wherever his bell does, as far as the fight lets him: nothing may stand there but his barn)
  const yard = yokeSite(w);
  if (yard) {
    const { mid, door } = yard, most = yard.r + YOKE.leash, deep = Math.hypot(door.x - mid.x, door.y - mid.y), ux = (door.x - mid.x) / deep, uy = (door.y - mid.y) / deep;
    const blocked: string[] = [];
    for (let a = -most; a <= most; a++) for (let c = -most; c <= most; c++) if (Math.hypot(a, c) < most && !(a * ux + c * uy > deep - 4 && Math.abs(a * uy - c * ux) < 8) && !clearWay(w, mid.x + a, mid.y + c, mid.x + a + 0.9, mid.y + c)) blocked.push(`${a},${c}`);
    if (blocked.length) faults.push(`the yard isn't open at ${blocked.length} places: ${blocked.slice(0, 4).join(' ')} from its middle`);
    for (const [what, q] of Object.entries({ hook: { x: yard.hook.x - ux, y: yard.hook.y - uy }, held: yard.held, turid: yard.turid, west: yard.ways[0].from, east: yard.ways[1].from })) if (!reached(q.x, q.y)) faults.push(`no way to the yard's ${what}`);
  }
  return faults;
}
