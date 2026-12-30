/**
 * The lamps' story on its land (land-tales.ts `lamps`): what of it lies beyond words. By day the town is full of people and none of
 * its lamps burns; after dark the shades have it. The goblins' shaman wears the antlers, and drops them where he falls. The herd runs
 * at the old stones only after dark, and turns on nobody until the antlers are there. When the stag has them back, the story is over.
 * why: design/2026-12-29-the-lamps
 */
import { spotHad, spotKept, type Deeds } from './deeds';
import { ARCH } from './archetypes';
import { crowdOf } from './bystanders';
import { THING, inReach, layThing, moveThing, thingOf, withCarry } from './carry';
import { isDark } from './day';
import { marker, taleEnded } from './folk';
import { len } from './geom';
import type { Mode } from './mode';
import { NIGHT, NIGHT_PHASE, nightFire, nightPhase } from './night-camp';
import { markerOf } from './room';
import { STAG_PHASE, giveAntlers, stagGone, stagHad, stagKept, stagPhase, withStag } from './stag';
import { newCarter } from './carter-state';
import { carterHad, carterKept, tickCarter } from './carter';
import { newWolves, tickWolves, wolfRules } from './wolves';
import { newRoadDeer, settleDeer, tickRoadDeer } from './road-deer';
import { newWatch, tickWatch } from './watch-fires';
import { tickWalk, walkShadowless, walking } from './stag-walk';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const LAMPS = {
  /** Which of the goblins' camp wears the antlers, by his number in its list (trip-stops.ts). */
  shaman: 4,
  /** u from the middle of the old stones that somebody has to be for their walls and lamps to be laid, and u that the antlers have to be for the stag to turn on them. */
  near: 45, sees: 20,
} as const;
const CAMP = STOPS.findIndex((s) => s.id === 'camp'), TOWN = STOPS.findIndex((s) => s.id === 'town');

/** Is this the lamps' land? */
export const inLamps = (w: World): boolean => !!w.stag && !!w.trip && !!marker(w, 'tale-lamps');
/** Is the herd at the old stones to be seen? After dark, once it is over until everybody has turned their back on it, and as they walk through the town. */
export const herdOut = (w: World): boolean => {
  const p = stagPhase(w);
  return !!w.stag && (!inLamps(w) || (p === STAG_PHASE.over ? !stagGone(w) || walking(w) : p !== STAG_PHASE.quiet || (isDark(w) && !taleEnded(w))));
};
/** Is somebody near enough to the old stones for what stands there to matter, within `d` u? */
export function byStones(w: World, d: number = LAMPS.near): boolean {
  const m = marker(w, 'stag'), b = w.bodies;
  if (m) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - m.x, b.y[s] - m.y) < d) return true;
  return false;
}
/** Are the antlers here, on somebody's back or on the ground? */
function broughtBack(w: World): boolean {
  const m = marker(w, 'stag')!, t = thingOf(w, THING.antlers);
  return !!t && !t.fixed && len(t.x - m.x, t.y - m.y) < LAMPS.sees;
}

/** Those from the town, whose shadows the stag took: they throw none until it has its antlers back and has walked past them. */
const ROBBED: readonly string[] = ['calm-signe', 'calm-town', 'calm-inn', 'calm-lit', 'calm-bo', 'calm-bo-there', 'calm-egil', 'calm-egil-still'];
export function shadowless(w: World, i: number): boolean {
  const b = w.bodies;
  if (b.kind[i] !== KIND.ally || !inLamps(w) || (taleEnded(w) && !walkShadowless(w, b.x[i], b.y[i]))) return false;
  return b.arch[i] === ARCH.patient ? w.trip!.stop[i] === TOWN + 1 : b.arch[i] === ARCH.bystander && ROBBED.includes(crowdOf(w, i) ?? '');
}
/** Is this Per, in the town once everybody has theirs back? His is a bit long. */
export const longShadow = (w: World, i: number): boolean => !!w.trip && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.bystander && w.trip.place[i] === 2 && crowdOf(w, i) === 'calm-lit';
/** The body of the shaman who wears the antlers, or -1. */
export function antlered(w: World): number {
  const t = w.trip, b = w.bodies;
  if (t && inLamps(w) && thingOf(w, THING.antlers)?.fixed && stagPhase(w) !== STAG_PHASE.over) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (t.stop[i] === CAMP + 1 && t.place[i] === LAMPS.shaman && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shaman && alive(w, i)) return i;
  return -1;
}
/** They go where he goes, and lie where he falls. */
function tickAntlers(w: World): void {
  const t = thingOf(w, THING.antlers);
  if (!t?.fixed || stagPhase(w) === STAG_PHASE.over) return;
  const i = antlered(w);
  if (i >= 0) moveThing(w, t.k, w.bodies.x[i], w.bodies.y[i], true);
  else if (w.trip!.stops[CAMP * STOP_SLOTS] !== STOP_PHASE.ahead) moveThing(w, t.k, t.x, t.y);
}

/** The antlers wherever the party left them, the herd and Bo. */
const LAMPS_DEEDS: Deeds = {
  id: 'lamps',
  keep: (w) => { const t = thingOf(w, THING.antlers), free = !!t && !t.fixed; return { ...stagKept(w), ...carterKept(w), x: free ? spotKept(t.x) : 0, y: free ? spotKept(t.y) : 0 }; },
  bring: (w, had) => {
    stagHad(w, had); carterHad(w, had);
    const t = thingOf(w, THING.antlers), stag = marker(w, 'stag');
    if (t && had('over') && stag) moveThing(w, t.k, stag.x, stag.y, true); else if (t && had('x')) moveThing(w, t.k, spotHad(had('x')), spotHad(had('y')));
  },
};

/** A road that may have the lamps' story on it. */
export function withLamps(m: Mode): Mode {
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-lamps') && !!markerOf(w.def, 'stag');
  // (somebody by a camp's fire has other uses for the key: what they set round it, and their evening)
  const atFire = (w: World): number => {
    const f = nightPhase(w) === NIGHT_PHASE.lit ? nightFire(w) : undefined, b = w.bodies;
    let all = 0;
    if (f) for (let s = 0; s < MAX_SEATS; s++) if (w.night!.hold[s] || w.night!.sit[s] || (len(b.x[s] - f.x, b.y[s] - f.y) < NIGHT.setTo && !inReach(w, s))) all |= 1 << s;
    return all;
  };
  return withCarry(withStag({
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) { w.deer = newRoadDeer(); settleDeer(w); w.wolves = newWolves(); w.watch = newWatch(w); w.carter = newCarter(); } const f = here(w) && markerOf(w.def, 'fire'); if (f) moveThing(w, layThing(w, THING.antlers, f.x, f.y), f.x, f.y, true); },
    director: (w) => { m.director(w); if (inLamps(w)) { tickAntlers(w); tickRoadDeer(w); tickWolves(w); tickWatch(w); tickCarter(w); if (taleEnded(w)) tickWalk(w); } },
    enemies: wolfRules(m),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.deer ? [w.deer] : []), ...(w.wolves ? [w.wolves] : []), ...(w.watch ? [w.watch] : []), ...(w.carter ? [w.carter] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.deer ? [LAMPS_DEEDS] : [])],
  }, { has: here, near: (w) => byStones(w), out: isDark, begins: (w) => !taleEnded(w) && broughtBack(w) }), (w, inputs) => atFire(w) | giveAntlers(w, inputs), here);
}

