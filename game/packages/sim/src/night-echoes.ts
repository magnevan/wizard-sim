/**
 * The night the stag was shot, on the lamps' land: after dark some of the shadows do again what their people did then. In the town's street
 * the stag walks in and is shot; then two goblins run off from the inn with its antlers and the innkeeper runs after them, all the way to
 * the goblins' camp. Once the story has ended there is only one, somebody's nobody knows, that walks out of the town and off the land.
 * They take no notice of anybody and nothing touches them, so they are no bodies: where each is follows from the clock
 * alone, the same for every player. The ways they go are night-road.ts's. why: design/2026-12-29-the-lamps
 */
import { isDark } from './day';
import { marker, taleEnded } from './folk';
import { len } from './geom';
import { ECHO, far } from './night-road';
import type { MarkerDef } from './room';
import { atan2Turns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import type { World } from './world';

export type EchoWho = 'stag' | 'hunter' | 'goblin' | 'other' | 'keeper' | 'last';
/** One of them: what it does and since when (s), and how much of it there is (0 to 1). */
export interface Echo { key: string; who: EchoWho; x: number; y: number; face: number; does: 'walks' | 'falls' | 'stands' | 'aims' | 'runs'; t: number; k: number }

export interface EchoWays { run: readonly MarkerDef[]; stag: readonly MarkerDef[]; last: readonly MarkerDef[] }

const TOWN = STOPS.findIndex((s) => s.id === 'town');

const wayOf = (w: World, id: string): MarkerDef[] => { const out: MarkerDef[] = []; for (let n = 0, m = marker(w, `${id}-0`); m; m = marker(w, `${id}-${++n}`)) out.push(m); return out; };
/** `l` u along a way: where, and which way it goes there. */
function on(way: readonly MarkerDef[], l: number): { x: number; y: number; face: number } {
  let left = Math.max(0, l);
  for (let n = 1; n < way.length; n++) {
    const a = way[n - 1], b = way[n], d = far(a, b);
    if (left <= d || n === way.length - 1) { const k = Math.min(1, left / (d || 1)); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, face: atan2Turns(b.y - a.y, b.x - a.x) }; }
    left -= d;
  }
  return { x: way[0].x, y: way[0].y, face: 0 };
}

/** The ways of that night on this land; undefined where there are none. */
export function echoWays(w: World): EchoWays | undefined { return w.trip && marker(w, 'echo-run-0') ? { run: wayOf(w, 'echo-run'), stag: wayOf(w, 'echo-stag'), last: wayOf(w, 'echo-last') } : undefined; }
const longOf = (way: readonly MarkerDef[]): number => way.reduce((s, m, k) => s + (k ? far(way[k - 1], m) : 0), 0);
/** Everything of that night there is to be seen now, `t` s into the game. */
export function echoesNow(w: World, ways: EchoWays | undefined, t = w.clock[0] / 60): Echo[] {
  if (!w.trip || !ways || !isDark(w)) return [];
  if (taleEnded(w)) {
    const all = longOf(ways.last), s = t % (all / ECHO.last + ECHO.rests), l = s * ECHO.last;
    return ways.last.length > 1 && l < all ? [{ key: 'last', who: 'last', ...on(ways.last, l), does: 'walks', t: s, k: Math.min(1, l / ECHO.thins, (all - l) / ECHO.thins) }] : [];
  }
  const out: Echo[] = [], { run, stag } = ways, town = marker(w, 'town')!, now = t % ECHO.round, n = Math.floor(t / ECHO.round);
  const fights = w.trip.stops[TOWN * STOP_SLOTS] !== STOP_PHASE.won, there = (e: Echo): void => { if (fights) e.k = Math.min(e.k, (len(e.x - town.x, e.y - town.y) - ECHO.town) / ECHO.ends); if (e.k > 0) out.push(e); };
  if (stag.length > 1) {
    const at = on(stag, now * ECHO.walks), falls = now - ECHO.comes, hit = on(stag, ECHO.walks * ECHO.comes);
    there({ key: 'stag', who: 'stag', ...at, does: falls < 0 ? 'walks' : 'falls', t: falls < 0 ? now : falls, k: Math.min(1, now / 2, (ECHO.lies + ECHO.fades - falls) / ECHO.fades) });
    // (across the street from where the people wait by the last lamp)
    const [p, z] = [stag[stag.length - 2], stag[stag.length - 1]], d = far(p, z) || 1, folk = marker(w, 'townsman-1') ?? town, side = (p.y - z.y) * (folk.x - z.x) - (p.x - z.x) * (folk.y - z.y) > 0 ? -1 : 1;
    const back = { x: (p.x - z.x) / d, y: (p.y - z.y) / d }, m = { x: hit.x + back.y * side * ECHO.across - back.x * ECHO.past, y: hit.y - back.x * side * ECHO.across - back.y * ECHO.past }, aims = now - ECHO.aims;
    there({ key: 'hunter', who: 'hunter', x: m.x, y: m.y, face: atan2Turns((aims < 0 ? at.y : hit.y) - m.y, (aims < 0 ? at.x : hit.x) - m.x), does: aims < 0 ? 'stands' : 'aims', t: Math.max(0, aims), k: Math.min(1, (now - ECHO.hunter) / 1.5, (ECHO.gone - now) / 1.5) });
  }
  const long = longOf(run);
  for (let q = n; q >= 0; q--) {
    const gone = (t - q * ECHO.round - ECHO.leave) * ECHO.runs;
    if (gone - ECHO.keeper > long) break;
    for (const [who, by] of [['goblin', 0], ['other', ECHO.second], ['keeper', ECHO.keeper]] as const) {
      const l = gone - by;
      if (l > 0 && l < long) there({ key: `${who}${q % 8}`, who, ...on(run, l), does: 'runs', t: l / ECHO.runs, k: Math.min(1, l / (ECHO.ends / 3), (long - l) / ECHO.ends) });
    }
  }
  return out;
}
