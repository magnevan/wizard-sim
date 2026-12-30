/**
 * Goblins who carry somebody off (the stop `carried`, trip-stops.ts). A villager lies tied up on their sledge. As soon as they notice
 * a wizard one of them takes the rope and drags it away along the road, the way no wizard stands, while the others hold the party up.
 *
 * The sledge is nobody's body: it follows whoever has the rope, and lies still while nobody does. Whoever pulls can be killed,
 * frozen or knocked off it, and then the nearest goblin who can comes for the rope: whoever stopped the sledge has to hold that
 * spot. With all of them beaten the villager is free. With the sledge out of reach they are gone, for good.
 *
 * All of it lives in w.trip.haul. why: design/2026-12-27-fights-you-cant-leave
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { len } from './geom';
import type { Post } from './mode';
import { clearWay, wayTo } from './nav';
import { packGive } from './pack';
import { markerOf } from './room';
import { spawnAlly } from './spawn';
import { atan2Turns } from './trig';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const HAUL = {
  /** u/s the sledge is dragged at: a wizard at a run catches up with it, one who has stopped to fight doesn't. And u/s a goblin runs for the rope at. */
  pace: 2.6, runs: 4.4,
  /** u of rope between the sledge and whoever pulls, and u from its end that somebody can take it. */
  rope: 3.6, takes: 1.1,
  /** s the rope lies there after somebody was knocked off it, before the next one goes for it. */
  lies: 1.5,
  /** u from every wizard that the sledge is out of reach; and from them at the end of its way, where it leaves the road. */
  lost: 45, slips: 27,
  /** u at which whoever walks beside the sledge turns on a wizard. */
  guards: 9,
  /** What the villager gives the party. */
  coins: 8, provisions: 1,
} as const;
/** Where the villager has got to: tied up where they were taken, on their way, free, or gone. */
export const HAUL_PHASE = { none: 0, tied: 1, off: 2, free: 3, gone: 4 } as const;
/** w.trip.haul slots: where the sledge is and which way it points (turns); which way it goes (0 back, 1 on) and the marker it goes to next; whoever has the rope or runs for it, plus one; ticks the rope has lain there, or, once they are free, the tick they were freed; and the villager's body, plus one. */
const H = { phase: 0, x: 1, y: 2, face: 3, side: 4, next: 5, by: 6, lain: 7, who: 8 } as const;
export const HAUL_SLOTS = 9;
/** Who of the people along the roads it is, for whoever draws them; whoever they got away with is drawn the same at the stones (bystanders.ts `brought`). */
export const VILLAGER = 2;

/** Who else can pull, besides ordinary goblins. */
const HANDY: readonly number[] = [ARCH.caster, ARCH.grabber, ARCH.shieldbearer];

const next = (w: World, side: number, n: number): { x: number; y: number } | undefined => markerOf(w.def, `haul-${side}-${n}`);
const has = (w: World): Float64Array => w.trip!.haul;
export const haulPhase = (w: World): number => w.trip?.haul[H.phase] ?? HAUL_PHASE.none;
/** Is there still somebody to save? */
export const held = (w: World): boolean => haulPhase(w) === HAUL_PHASE.tied || haulPhase(w) === HAUL_PHASE.off;

/** They got away with whoever it was. */
export function haulGone(w: World): void { has(w).fill(0); has(w)[H.phase] = HAUL_PHASE.gone; }

/** The sledge, for whoever draws it: where it is, which way it points, who has the rope in hand (-1: it lies there), the villager's body, and the tick they were freed. Null where there is none. */
export function sledgeNow(w: World): { x: number; y: number; face: number; by: number; who: number; phase: number; freed: number } | null {
  if (haulPhase(w) === HAUL_PHASE.none || haulPhase(w) === HAUL_PHASE.gone) return null;
  const h = has(w);
  return { x: h[H.x], y: h[H.y], face: h[H.face], by: pulls(w) ? h[H.by] - 1 : -1, who: h[H.who] - 1, phase: h[H.phase], freed: h[H.phase] === HAUL_PHASE.free ? h[H.lain] : 0 };
}

/** The sledge stands where the villager was taken, and they lie on it. (`tag` is what the stop knows them by.) */
export function layHaul(w: World, at: { x: number; y: number }, tag: number): void {
  if (haulPhase(w) !== HAUL_PHASE.none && !held(w)) return;
  const h = has(w), was = h[H.who];
  h.fill(0);
  h[H.phase] = HAUL_PHASE.tied; h[H.x] = at.x; h[H.y] = at.y;
  const to = next(w, 1, 0);
  h[H.face] = to ? atan2Turns(to.y - at.y, to.x - at.x) : 0;
  const i = was || spawnAlly(w, ARCH.patient, at.x, at.y, { face: h[H.face] }) + 1;
  if (!i) { h[H.phase] = HAUL_PHASE.none; return; }
  h[H.who] = i; w.trip!.stop[i - 1] = tag; w.trip!.place[i - 1] = VILLAGER; w.bodies.hp[i - 1] = w.bodies.maxHp[i - 1];
  bind(w);
}
/** The villager is where the sledge is, and stays down. */
function bind(w: World): void {
  const h = has(w), b = w.bodies, i = h[H.who] - 1;
  b.x[i] = h[H.x]; b.y[i] = h[H.y]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = h[H.face]; b.down[i] = 3;
}

const fit = (w: World, i: number): boolean => { const b = w.bodies; return i >= MAX_SEATS && b.kind[i] === KIND.enemy && alive(w, i) && !b.stun[i] && !b.frozen[i] && !b.down[i] && !b.root[i]; };
/** Where the rope is taken hold of. */
const end = (w: World, i: number): number => len(w.bodies.x[i] - has(w)[H.x], w.bodies.y[i] - has(w)[H.y]);
/** Has somebody the rope in hand? */
function pulls(w: World): boolean {
  const h = has(w), i = h[H.by] - 1;
  return h[H.phase] === HAUL_PHASE.off && h[H.by] > 0 && fit(w, i) && end(w, i) <= HAUL.rope + HAUL.takes;
}
/** u from the sledge to the nearest wizard on their feet; Infinity with everybody down. */
function nearest(w: World): number {
  const h = has(w), b = w.bodies;
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && !b.downed[s]) d = Math.min(d, len(b.x[s] - h[H.x], b.y[s] - h[H.y]));
  return d;
}

/** Is the villager's body still theirs? (The Tools panel can clear everybody away.) */
const stillThere = (w: World): boolean => { const i = has(w)[H.who] - 1; return w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.patient; };
/** While the whole party is down nothing else here moves, and the villager still lies tied up. */
export function holdHaul(w: World): void { if (held(w) && stillThere(w)) bind(w); }

/** The stop's tick: `up` is whether they have noticed anybody, `mine` whether body i is one of them who has. */
export function tickHaul(w: World, up: boolean, mine: (i: number) => boolean): void {
  if (!held(w)) return;
  const h = has(w), b = w.bodies;
  if (!stillThere(w)) { h.fill(0); h[H.phase] = HAUL_PHASE.gone; return; }
  if (h[H.phase] === HAUL_PHASE.tied) {
    bind(w);
    if (!up) return;
    // the way the nearest wizard is further from, as long as there is some road that way
    const far = [0, 1].map((side) => { const m = next(w, side, 1); let d = Infinity; if (!m) return -1; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s)) d = Math.min(d, len(b.x[s] - m.x, b.y[s] - m.y)); return next(w, side, 4) ? d : d / 100; });
    h[H.phase] = HAUL_PHASE.off; h[H.side] = far[1] >= far[0] ? 1 : 0; h[H.next] = 0; h[H.lain] = T(HAUL.lies);
  }
  if (h[H.by] && !(fit(w, h[H.by] - 1) && mine(h[H.by] - 1))) { h[H.by] = 0; h[H.lain] = 0; }
  const d = nearest(w), to = next(w, h[H.side], h[H.next]);
  // (with nobody left to take them they are as good as free)
  if (d < Infinity && (d > HAUL.lost || (!to && d > HAUL.slips)) && b.kind.some((kind, i) => kind === KIND.enemy && b.hp[i] > 0 && alive(w, i) && mine(i))) {
    // (whoever is with the sledge then goes with it)
    for (const i of [h[H.who] - 1, h[H.by] - 1]) if (i >= 0) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
    h.fill(0); h[H.phase] = HAUL_PHASE.gone;
    return;
  }
  if (!to) h[H.by] = 0; // at the end of the way with a wizard on them: they stand and fight
  else if (!h[H.by] && ++h[H.lain] > T(HAUL.lies)) {
    // (an ordinary goblin if there is one, else any other with a hand free)
    let best = Infinity;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const far = fit(w, i) && mine(i) ? end(w, i) + (ARCHETYPES[b.arch[i]].drums ? 0 : HANDY.includes(b.arch[i]) ? 1000 : Infinity) : Infinity; if (far < best) { best = far; h[H.by] = i + 1; } }
  }
  if (to && pulls(w)) {
    const i = h[H.by] - 1, l = end(w, i), dx = b.x[i] - h[H.x], dy = b.y[i] - h[H.y];
    if (l > HAUL.rope) { h[H.x] += (dx / l) * (l - HAUL.rope); h[H.y] += (dy / l) * (l - HAUL.rope); h[H.face] = atan2Turns(dy, dx); }
    if (len(to.x - b.x[i], to.y - b.y[i]) < 1.5) h[H.next]++;
  }
  bind(w);
}

/** Where body i goes for the sledge's sake, or undefined: to the rope, along the road with it, or, if `beside`, at the sledge's side. */
export function haulPost(w: World, i: number, beside: boolean): Post | undefined {
  if (haulPhase(w) !== HAUL_PHASE.off) return undefined;
  const h = has(w), b = w.bodies, own = ARCHETYPES[b.arch[i]].speed * b.speedMult[i];
  // (round a bend by the road's own markers. The ground itself is searched only with none of those in sight, and then for a marker: a search
  // goes over the whole map and is kept by where it leads, so one for a spot that moves would run anew every few ticks)
  const go = (x: number, y: number, pace: number): Post => {
    if (clearWay(w, b.x[i], b.y[i], x, y)) return [x, y, pace / own];
    const marks = [0, 1].flatMap((n) => next(w, h[H.side], h[H.next] + n) ?? []), by = marks.find((m) => len(m.x - b.x[i], m.y - b.y[i]) > 1.5 && clearWay(w, b.x[i], b.y[i], m.x, m.y));
    if (by || !marks.length) return [by?.x ?? x, by?.y ?? y, pace / own];
    const [px, py] = wayTo(w, i, marks[0].x, marks[0].y);
    return [px, py, pace / own];
  };
  if (h[H.by] === i + 1) { const to = pulls(w) && next(w, h[H.side], h[H.next]); return to ? go(to.x, to.y, HAUL.pace) : go(h[H.x], h[H.y], HAUL.runs); }
  if (!beside || !next(w, h[H.side], h[H.next])) return undefined;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < HAUL.guards) return undefined;
  return go(h[H.x], h[H.y] + 1.6, HAUL.runs);
}

/** They are beaten: whoever they held is free, and gives the party something. */
export function freeHeld(w: World): void {
  if (!held(w)) return;
  const h = has(w), i = h[H.who] - 1;
  h[H.phase] = HAUL_PHASE.free; h[H.by] = 0; h[H.lain] = w.clock[0];
  w.bodies.down[i] = 0; w.bodies.hp[i] = w.bodies.maxHp[i];
  packGive(w, 'coin', HAUL.coins); packGive(w, 'provisions', HAUL.provisions);
}
/** Where somebody freed stands: a step off the sledge. */
export const freedAt = (w: World, i: number): Post | undefined => (haulPhase(w) === HAUL_PHASE.free && has(w)[H.who] === i + 1 ? [has(w)[H.x] + 1.2, has(w)[H.y] + 1.6] : undefined);
