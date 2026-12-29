/** A test wizard on the land of the long furrow (furrow-land.ts): takes the bell, leads the ox home and fights for his yoke there, alone or with friends who come along, for furrow-land.test.ts and for the lands dealt when the game is published (scripts/deal-lands.mjs). */
import { BTN, KIND, MAX_SEATS, NO_INPUT, OX_DOES, STOP_PHASE, THING, YOKE_PHASE, bellTaken, botInput, carriedBy, createWorld, inReach, logFences, markerOf, newBotMemory, oxHome, oxNow, quantize, step, stopPhase, thingOf, yokeNow, yokeOn, yokeSite, type BotMemory, type PlayerInput, type Room, type World } from '../src';
import { clearWay, wayTo } from '../src/nav';
import { segLen } from '../src/walls';
import { clear, fightOn, party, walk } from './yoke-party';

type Pt = readonly [number, number];
const run = (w: World, name: string): Pt[] => { const out: Pt[] = []; for (let m = markerOf(w.def, `${name}-0`); m; m = markerOf(w.def, `${name}-${out.length}`)) out.push([m.x, m.y]); return out; };
const off = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The points of the roads from one spot to another, the shortest way; `free`: over no bridge, which is what the ox needs. */
export function byRoad(w: World, from: Pt, to: Pt, free = false): Pt[] {
  const all: Pt[] = [], next: number[][] = [], join = (a: number, b: number): void => { next[a].push(b); next[b].push(a); };
  const lines = free ? [run(w, 'furrow'), run(w, 'bell-walk')] : ['road', 'lane'].flatMap((what) => { const got: Pt[][] = []; for (let r = 0; markerOf(w.def, `${what}-${r}-0`); r++) got.push(run(w, `${what}-${r}`)); return got; });
  for (const line of lines) line.forEach((p, n) => { all.push(p); next.push([]); if (n) join(all.length - 2, all.length - 1); });
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (off(all[a], all[b]) < (free ? 5 : 2.5)) join(a, b);
  const near = (p: Pt): number => all.reduce((best, q, n) => (off(q, p) < off(all[best], p) ? n : best), 0), end = near(from), d = all.map(() => Infinity), back = all.map(() => -1), done = new Set<number>();
  const start = near(to); d[start] = 0; // (from the far end, so that the way comes out in order)
  for (;;) { let at = -1; for (let n = 0; n < all.length; n++) if (!done.has(n) && d[n] < Infinity && (at < 0 || d[n] < d[at])) at = n; if (at < 0 || at === end) break; done.add(at); for (const n of next[at]) { const v = d[at] + off(all[at], all[n]); if (v < d[n]) { d[n] = v; back[n] = at; } } }
  const way: Pt[] = []; for (let n = end; n >= 0; n = back[n]) way.push(all[n]);
  return [...way, to];
}
/** What a friend does on the way: fights whoever is close, and otherwise keeps near the first wizard. */
const minds = new WeakMap<World, BotMemory[]>();
function along(w: World, s: number): PlayerInput {
  const b = w.bodies, me: Pt = [b.x[s], b.y[s]], d = off(me, [b.x[0], b.y[0]]), mem = minds.get(w) ?? minds.set(w, Array.from({ length: MAX_SEATS }, newBotMemory)).get(w)!;
  if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
  if (d < 14 && b.kind.some((kind, i) => kind === KIND.enemy && b.hp[i] > 0 && off(me, [b.x[i], b.y[i]]) < 7)) return botInput(w, s, mem[s]);
  return d > 3 + s ? toward(w, [b.x[0], b.y[0]], 0, s) : NO_INPUT;
}
/** One tick, the first wizard doing `inp`, and nobody ever worn down: this is about where everybody goes, and not about who wins. */
export function tick(w: World, inp: PlayerInput): void {
  step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s ? along(w, s) : inp)));
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !w.bodies.downed[s]) w.bodies.hp[s] = w.bodies.maxHp[s];
}
export const toward = (w: World, [x, y]: Pt, buttons = 0, s = 0): PlayerInput => { const [a, b] = wayTo(w, s, x, y), dx = a - w.bodies.x[s], dy = b - w.bodies.y[s], l = Math.hypot(dx, dy) || 1; return quantize({ ...NO_INPUT, moveX: (dx / l) * 127, moveY: (dy / l) * 127, aimX: 32, buttons }); };
export const bellAt = (w: World): Pt => { const t = thingOf(w, THING.bell)!; return [t.x, t.y]; };
const press = (w: World): void => { tick(w, NO_INPUT); tick(w, quantize({ ...NO_INPUT, buttons: BTN.use })); };

export interface Led { home: boolean; why: string; /** s from the bell to the yard, to get the bell, and s the yoke took, by round. */ secs: number; took: number; rounds: number[]; shoves: number; /** How often one of them fell in the yard, and the round began afresh. */ falls: number; again: number }
/** Round the end of a log fence that still lies across the way to a spot: by the nearer end, or, `other`, the one further off. The spot itself with none between. */
function pastLogs(w: World, me: Pt, at: Pt, other: boolean): Pt {
  const side = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const f of logFences(w)) {
    if (f.broke) continue;
    const l = Math.hypot(f.x2 - f.x1, f.y2 - f.y1) || 1, ux = (f.x2 - f.x1) / l, uy = (f.y2 - f.y1) / l, a: Pt = [f.x1, f.y1], b: Pt = [f.x2, f.y2], here = side(a, b, me);
    if (here * side(a, b, at) >= 0) continue;
    // (a line that only just misses its end still catches on it)
    if (side(me, at, a) * side(me, at, b) > 0 && Math.min(segLen(...a, ...me, ...at), segLen(...b, ...me, ...at)) > 1.1) continue;
    // on this side to beyond the end, and from there across
    const over = here > 0 ? 1 : -1, corner = (u: number, v: number): Pt => [f.x1 + ux * u + uy * over * v, f.y1 + uy * u - ux * over * v];
    const u = [-2.2, l + 2.2].sort((p, q) => off(me, corner(p, 0)) + off(corner(p, 0), at) - off(me, corner(q, 0)) - off(corner(q, 0), at))[other ? 1 : 0];
    return off(me, corner(u, -1)) < 1 ? corner(u, 1.5) : corner(u, -1);
  }
  return at;
}
/** Walks to spot after spot. Something may lie across the way, and then it goes along it, now one way and now the other, a little further each time. `tries`: how often it has had to since it last got on. */
class Legs {
  tries = 0;
  /** Ticks without coming nearer, or below 0 those it still goes aside. */
  private still = 0;
  private best = Infinity;
  private readonly p = party();
  anew(): void { this.tries = this.still = 0; this.best = Infinity; }
  to(w: World, spot: Pt): void {
    const b = w.bodies, at = pastLogs(w, [b.x[0], b.y[0]], spot, this.tries % 4 > 1), dx = at[0] - b.x[0], dy = at[1] - b.y[0], d = Math.hypot(dx, dy) || 1;
    // (round him where he is in the way, as in the yard; for a while at a time, as there may be no way on either side)
    if (w.clock[0] % 1200 < 800 && oxNow(w) && off(oxNow(w)!.middle, [b.x[0], b.y[0]]) < 9 && !clear(w, b.x[0], b.y[0], b.x[0] + dx * Math.min(1, 9 / d), b.y[0] + dy * Math.min(1, 9 / d))) { tick(w, quantize({ ...NO_INPUT, ...walk(w, 0, this.p, at[0], at[1]) })); return; }
    if (this.still < 0) { this.still++; const k = this.tries % 2 ? 127 : -127; tick(w, quantize({ ...NO_INPUT, moveX: (-dy / d) * k, moveY: (dx / d) * k })); return; }
    if (d < this.best - 0.3 || d > this.best + 6) { this.best = d; this.still = 0; } else if (++this.still > 60) { this.still = -80 * ++this.tries; this.best = Infinity; return; }
    tick(w, toward(w, at));
  }
}
/** u from the bell that it still fights. */
const LEASH = 30;
/** Fights for the bell till it is theirs. s, or -1. */
export function takeBell(w: World, secs = 240, watch?: (w: World) => void): number {
  const mem = newBotMemory(), b = w.bodies, legs = new Legs();
  for (let t = 0; t < secs * 60; t++) {
    watch?.(w);
    if (carriedBy(w, 0)) return Math.round(t / 60);
    if (inReach(w, 0) && t % 6 === 0) { press(w); continue; }
    const me: Pt = [b.x[0], b.y[0]], foe = b.kind.reduce((best, kind, i) => (kind === KIND.enemy && b.hp[i] > 0 && w.trip!.stop[i] && off(me, [b.x[i], b.y[i]]) < (best < 0 ? 11 : off(me, [b.x[best], b.y[best]])) ? i : best), -1), at = bellAt(w), free = thingOf(w, THING.bell)!.by < 0;
    // (it lets no fight draw it far off, to where it finds no way back from)
    if (foe >= 0 && off(me, at) < LEASH && !(free && off(me, at) < 14)) { legs.anew(); tick(w, botInput(w, 0, mem)); } else legs.to(w, at);
  }
  return -1;
}
/** s it fights whoever holds it up at the most, and s before it does again. */
const FIGHTS = 20, REST = 10;
/** Leads him home along the roads with the bell in hand, waiting whenever he falls behind, till the yoke wakes in the yard. `secs`: at the most. */
export function leadHome(w: World, secs = 600, watch?: (w: World) => void): { secs: number; shoves: number; why: string } {
  const b = w.bodies, yard = yokeSite(w)!, goal: Pt = [yard.held.x, yard.held.y], way = byRoad(w, [b.x[0], b.y[0]], goal, true);
  way.splice(-1, 0, [yard.mid.x, yard.mid.y]);
  // `still`: ticks without coming nearer to the next point. After a while it walks straight at it, then some other way, and at last to the point after it
  // (whoever holds it up, with no rock between, is fought until nobody is near, but no longer than FIGHTS s, and then not for REST s: the test wizard shoots at one behind a log for ever, where a player walks on)
  const mem = newBotMemory(), held = (d = 7): boolean => b.kind.some((kind, i) => kind === KIND.enemy && b.hp[i] > 0 && off([b.x[0], b.y[0]], [b.x[i], b.y[i]]) < d && clearWay(w, b.x[0], b.y[0], b.x[i], b.y[i]));
  // (home already, and he well inside: whoever ran after them is seen to first, for the yoke wakes in an empty yard)
  const inYard = (): boolean => off([b.x[0], b.y[0]], goal) < yard.r && off(oxNow(w)!.chest, [yard.mid.x, yard.mid.y]) < yard.r - 6 && b.kind.some((kind, i) => kind === KIND.enemy && b.hp[i] > 0 && off([b.x[i], b.y[i]], [yard.mid.x, yard.mid.y]) < yard.r + 4);
  // `fight`: ticks left of this one, and below 0 those of the pause after it; `fetches`: ticks the bell has been out of hand
  let shoves = 0, was = 0, n = 0, t = 0, still = 0, best = Infinity, fight = 0, fetches = 0;
  const legs = new Legs();
  for (; t < secs * 60; t++) {
    watch?.(w);
    if (yokeOn(w)) return { secs: Math.round(t / 60), shoves, why: '' };
    if (fight < 0) fight++; else if (fight > 0 && (!--fight || !held(9))) fight = -REST * 60;
    // (nobody casts with the bell in hand: it is put down for a fight, and taken up again after it. If it takes long to get back to it, whoever is about is in the way, or their thorns are)
    if (!carriedBy(w, 0)) {
      fetches++;
      if (b.downed[0]) tick(w, NO_INPUT);
      else if (inYard() || fight > 0 || (fetches % 1800 > 600 && held())) tick(w, botInput(w, 0, mem));
      else if (inReach(w, 0)) { legs.anew(); still = 0; best = Infinity; press(w); } else legs.to(w, bellAt(w));
      continue;
    }
    fetches = 0;
    while (n < way.length - 1 && (off([b.x[0], b.y[0]], way[n]) < 2.5 || still > 300)) { n++; still = 0; best = Infinity; }
    const ox = oxNow(w)!;
    const fights = (still > 30 || ox.does === OX_DOES.strains) && !fight && held();
    const me: Pt = [b.x[0], b.y[0]], behind = off(ox.chest, me), d = off(me, way[n]);
    if (fights || inYard()) { if (fights) fight = FIGHTS * 60; press(w); }
    // (out of his hearing he only stands and bellows: back to him, then)
    else if (off(me, goal) < 2) tick(w, NO_INPUT);
    else if (behind > 17 && ox.does !== OX_DOES.backs) tick(w, behind > 25 ? toward(w, ox.chest) : NO_INPUT);
    else {
      if (d < best - 0.3) { best = d; still = 0; } else still++;
      const straight = quantize({ ...NO_INPUT, moveX: ((way[n][0] - me[0]) / d) * 127, moveY: ((way[n][1] - me[1]) / d) * 127 });
      // (round whatever it is, him as often as not: now to one side of the way and now to the other, longer each time)
      const leg = Math.floor(Math.sqrt(Math.max(0, still - 180) / 45)), a = Math.atan2(way[n][1] - me[1], way[n][0] - me[0]) + (leg % 2 ? 1.75 : -1.75), aside = quantize({ ...NO_INPUT, moveX: Math.round(Math.cos(a) * 127), moveY: Math.round(Math.sin(a) * 127) });
      tick(w, still > 180 ? aside : still > 60 ? straight : toward(w, way[n]));
    }
    const now = w.furrow!.state[8]; if (now && !was) shoves++; was = now;
  }
  const ox = oxNow(w)!;
  return { secs, shoves, why: `he is at ${ox.chest.map(Math.round)} doing ${ox.does} with the bell at ${bellAt(w).map(Math.round)}, point ${n} of ${way.length}` };
}
/** The fight for the yoke, by a party that can fall (yoke-party.ts), till he sleeps at his door. */
export function breakYoke(w: World, secs = 1500, watch?: (w: World) => void): { why: string; rounds: number[]; falls: number; again: number } {
  const p = party(), rounds = [0, 0, 0]; let again = 0, was: number = YOKE_PHASE.gathers;
  for (let t = 0; t < secs * 60; t++) {
    const y = yokeNow(w)!;
    if (y.phase === YOKE_PHASE.sleeps) return { why: '', rounds: rounds.map((n) => Math.round(n / 60)), falls: p.falls, again };
    if (y.phase === YOKE_PHASE.gathers && was !== YOKE_PHASE.gathers) again++;
    was = y.phase; rounds[y.round]++;
    watch?.(w);
    fightOn(w, p);
  }
  const y = yokeNow(w)!;
  return { why: `the yoke is in phase ${y.phase} of round ${y.round} with ${Math.round(y.hp * 100)}% left, the ox at ${oxNow(w)!.chest.map(Math.round)}`, rounds: rounds.map((n) => Math.round(n / 60)), falls: p.falls, again };
}
/** The whole of it, the way a party of `seats` would who had heard nothing: up to the bell by the roads, the fight for it, home, and the yoke. */
export function bringHome(room: Room, seats = 1, seed = 3, secs = 700, watch?: (w: World) => void): Led {
  const w = createWorld(seed, seats, { room, dummies: false }), b = w.bodies, to = bellAt(w), way = byRoad(w, [b.x[0], b.y[0]], to);
  // (it runs past everybody else on the way there, and fights only those who have shut it in)
  const mem = newBotMemory(), shut = (): boolean => b.kind.some((kind, i) => kind === KIND.enemy && b.hp[i] > 0 && off([b.x[0], b.y[0]], [b.x[i], b.y[i]]) < 4);
  const legs = new Legs();
  let n = 0, t = 0, fights = 0;
  for (; t < 600 * 60 && !bellTaken(w); t++) { watch?.(w); while (n < way.length - 1 && off([b.x[0], b.y[0]], way[n]) < 2.5) n++; if (off([b.x[0], b.y[0]], bellAt(w)) < 25) break;
    if (legs.tries > 2 && fights < FIGHTS * 60 && shut()) { fights++; tick(w, botInput(w, 0, mem)); continue; }
    if (fights) { fights = 0; legs.anew(); }
    legs.to(w, way[n]);
  }
  const took = takeBell(w, 240, watch);
  if (took < 0) return { home: false, why: `nobody got the bell: it is at ${bellAt(w).map(Math.round)}, the wizard at ${[b.x[0], b.y[0]].map(Math.round)}`, secs: 0, took, shoves: 0, rounds: [], falls: 0, again: 0 };
  const led = leadHome(w, secs, watch);
  const fight = led.why ? { why: led.why, rounds: [], falls: 0, again: 0 } : breakYoke(w, 1500, watch);
  for (let q = 0; q < 5; q++) tick(w, NO_INPUT);
  return { home: oxHome(w) && stopPhase(w, 'farm') === STOP_PHASE.won, ...fight, secs: led.secs, took, shoves: led.shoves };
}
