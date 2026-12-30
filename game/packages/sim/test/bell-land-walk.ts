/**
 * Test wizards who play the land of "The supper bell" (bell-land.ts) from Kaja's quilt to the Cook: along the roads from place to place, with what
 * each of them asks for. They call the troll off the storehouse, let him finish his supper, and go up to the gate. For bell-land.test.ts and for the
 * lands dealt when the game is published (scripts/deal-lands.mjs).
 */
import { BELL_PHASE, BELL_SPOT, KIND, MAX_SEATS, NO_INPUT, POT, STOPS, STOP_PHASE, archesAll, createWorld, devBell, markerOf, potNow, setTired, step, stopPhase, stopsNow, taleEnded, trollFed, trollNow, TROLL, watchmanLies, type Room, type World } from '../src';
import { bellOnce, party } from './bell-party';
import { byRoad } from './furrow-walk';
import { Walker } from './oath-land-walk';

type Pt = readonly [number, number];
/** One of its places: s it took from the first blow, how often somebody fell there, how often all of them did, and how often the troll came. */
export interface BellPlace { id: string; won: boolean; secs: number; falls: number; again: number; troll: number }
export interface BellWalked { ended: boolean; why: string; secs: number; places: BellPlace[]; falls: number; fed: boolean }
const off = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The places of the story on this land in the order a party meets them that goes to the nearest next one, and the Cook last. `skip`: those it walks by; `only`: just these, and not the Cook; `hungry`: it goes to the Cook without feeding the troll. */
export function playBell(id: Room, seats = 1, o: { seed?: number; skip?: readonly string[]; only?: readonly string[]; hungry?: boolean; /** Straight to the Cook, with the troll fed or not. */ cook?: 'fed' | 'hungry'; /** How tired it goes up to the gate. */ tired?: number; watch?: (w: World, what: string) => void } = {}): BellWalked {
  const w = createWorld(o.seed ?? 3, seats, { room: id, dummies: false }), b = w.bodies, p = new Walker(w, o.watch), out: BellPlace[] = [], t0 = w.clock[0], at = (m: string): Pt => { const q = markerOf(w.def, m)!; return [q.x, q.y]; };
  p.spares = (i) => watchmanLies(w, i) || i === trollNow(w)?.i;
  const skip = ['hold', 'vigil', 'apiary', ...(o.skip ?? []), 'stronghold', ...(o.hungry ? ['trollpot', 'trollhollow'] : [])], left = stopsNow(w).map((s) => STOPS[s.k]).filter((s) => s.at && !s.id.startsWith('calm') && !skip.includes(s.id) && (!o.only || o.only.includes(s.id))).map((s) => s.id);
  const lead = (): number => Math.max(0, [0, 1, 2, 3].find((q) => w.seats.active[q] && !b.downed[q]) ?? 0), me = (): Pt => [b.x[lead()], b.y[lead()]];
  const done = (why: string): BellWalked => ({ ended: taleEnded(w), why, secs: Math.round((w.clock[0] - t0) / 60), places: out, falls: p.falls, fed: trollFed(w) });
  const goTo = (to: Pt, near: number, till: () => boolean, goal: string): boolean => {
    let way = byRoad(w, me(), to), n = 0;
    const most = 60 * (90 + way.length * 3);
    for (; !till() && off(me(), to) > near; n += p.foes().some((i) => off(me(), [b.x[i], b.y[i]]) < 16) ? 0 : 1) {
      if (n > most) return false;
      while (way.length > 1 && off(me(), way[0]) < 4) way.shift();
      if (w.clock[0] % 600 === 0) way = byRoad(w, me(), to);
      p.tick(...way[0], 11, goal);
    }
    return true;
  };
  /** To the hammer of place `place`, and three slow knocks. False if it takes too long. */
  const knock = (place: string, heard: () => boolean): boolean => {
    const a = archesAll(w).find((q) => q.id === place)!, spot: Pt = [a.x + BELL_SPOT.x, a.y + BELL_SPOT.y];
    for (let n = 0; n < 60 * 120; n++) {
      if (heard()) return true;
      const s = lead(), near = p.foes().some((i) => off(me(), [b.x[i], b.y[i]]) < 6);
      if (off(me(), spot) < 0.5 && !near) { p.minds[s].plan = []; p.minds[s].hold = 0; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); o.watch?.(w, place); } else p.tick(...spot, near ? 11 : 6, place);
    }
    return false;
  };
  if (o.cook) { left.length = 0; devBell(w, o.cook === 'fed', false); const g = at('cook-gate'); for (let s = 0; s < MAX_SEATS; s++) { b.x[s] = g[0] + s; b.y[s] = g[1] + 34; } }
  while (left.length) {
    // (the pot has to be got back before there is a supper)
    left.sort((c, d) => off(me(), at(STOPS.find((s) => s.id === c)!.at)) - off(me(), at(STOPS.find((s) => s.id === d)!.at)));
    const next = left.splice(Math.max(0, left.findIndex((s) => !(s === 'trollhollow' && left.includes('trollpot')))), 1)[0], s = STOPS.find((q) => q.id === next)!, to = at(s.at), f0 = p.falls, k = STOPS.indexOf(s) + 1;
    const over = (): boolean => stopPhase(w, next) === STOP_PHASE.won;
    if (!goTo(to, 5, () => over() || stopPhase(w, next) === STOP_PHASE.fight, next)) return done(`${next} isn't reached from ${me().map(Math.round)}`);
    const from = w.clock[0]; let again = 0, was = stopPhase(w, next), troll = 0, there = false;
    for (let n = 0; !over() && n < 60 * 300; n++) {
      const him = trollNow(w); if (him && !there) troll++; there = !!him;
      if (next === 'trollhollow' && potNow(w)?.is === POT.back) { if (!knock(next, () => potNow(w)?.is !== POT.back)) return done('nobody comes to the knock at the hollow'); continue; }
      const foes = p.foes().filter((i) => w.trip!.stop[i] === k && !watchmanLies(w, i)).sort((c, d) => off(me(), [b.x[c], b.y[c]]) - off(me(), [b.x[d], b.y[d]])), i = foes[0], pot = potNow(w);
      if (next === 'village' && i === undefined && him?.does === TROLL.store) { if (!knock(next, () => trollNow(w)?.does !== TROLL.store)) return done('the troll stays at the storehouse'); continue; }
      p.tick(...(next === 'trollhollow' && pot && (i === undefined || off([b.x[i], b.y[i]], [pot.x, pot.y]) > 9) ? [pot.x - 1.5, pot.y + 2.4] as const : i !== undefined ? [b.x[i], b.y[i]] as const : to), next === 'trollhollow' ? 9 : 14, next);
      const now = stopPhase(w, next); if (was === STOP_PHASE.fight && (now === STOP_PHASE.ahead || now === STOP_PHASE.laid)) again++; was = now;
    }
    out.push({ id: next, won: over(), secs: Math.round((w.clock[0] - from) / 60), falls: p.falls - f0, again, troll });
    for (let n = 0; n < 240; n++) p.tick(...me(), 11, next);
  }
  if (o.only) return done('');
  const gate = at('cook-gate'), f0 = p.falls;
  if (!goTo([gate[0], gate[1] + 18], 4, () => false, 'stronghold')) return done(`the gate isn't reached from ${me().map(Math.round)}`);
  // (they have made camp below the gate: it takes runes that come back as they should)
  setTired(w, o.tired ?? 0);
  const from = w.clock[0], team = party(); let again = 0, was = 0, best = 0;
  for (let n = 0; n < 60 * 1200 && !taleEnded(w); n++) {
    if (w.bell!.state[0] === BELL_PHASE.land || off(me(), gate) > 60) { if (!goTo([gate[0], gate[1] + 18], 4, () => false, 'stronghold')) return done('the way back to the gate'); }
    bellOnce(w, team); o.watch?.(w, 'stronghold');
    const down = [0, 1, 2, 3].every((q) => !w.seats.active[q] || !!b.downed[q] || b.kind[q] !== KIND.wizard); if (down && !was) again++; was = +down; best = Math.max(best, w.bell!.state[0]);
  }
  p.falls += team.falls;
  out.push({ id: 'stronghold', won: taleEnded(w), secs: Math.round((w.clock[0] - from) / 60), falls: p.falls - f0, again, troll: 0 });
  return done(taleEnded(w) ? '' : `the Cook stands in round ${best}`);
}
