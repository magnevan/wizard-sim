/**
 * The game master's moves as words, the way Claude types them (scripts/gm.mjs): read into the cheat that makes each
 * (sim cheats.ts, trip.ts moves), tried on a copy of the world first, and said back in plain words for the panel.
 */
import { SET_HELP } from './knobs';
import {
  ARCHETYPES, FOES, FOE_STATS, GM_ARG, HELP, STOPS, placeAt, TRIP_CREWS, TRIP_MOVES, TUNE_STEPS, applyCheat, createWorld, restore, snapshot, stopPhase, stopsNow, STOP_PHASE, tripSpots,
  type Cheat, type Room, type World,
} from '@wizard-sim/sim';

export const stopName = (id: string): string => STOPS.find((s) => s.id === id)?.name ?? TRIP_CREWS.find((c) => c.id === id)?.name ?? id;
const foeId = (f: number): string => ARCHETYPES[FOES[f]].id;
export const foeName = (f: number): string => ARCHETYPES[FOES[f]].name;

/** What a move is about, for when the players may be told of it: a stop, a spot by the road, or every fight. */
export type About = { stop: string } | { spot: number } | 'fights';
export interface GmMove { cheat: Cheat; about: About; says: string }

const HOW = `Moves:
  reset <stop or spot>       it comes back as built (spot: where a crew was added)
  skip <stop or spot>        nobody waits there (skip camp: nor does a second band come to the cart)
  scale <stop> <size>        ${TRIP_MOVES.least} to ${TRIP_MOVES.most}, 0 as built; +1 is what one more friend would bring
  replay <stop> [size]       only when a player asks: laid again, and the party stands at its start
  add <crew> <spot>          a crew waits by the road
  help <stop or spot> <crew> one of them runs, and this crew comes too if he gets away; none: nobody runs; usual: as built
  tune <enemy> <stat> <step> -${TUNE_STEPS} to ${TUNE_STEPS}, 0 its own; one step is ${FOE_STATS.map((s) => `${s.id} ${s.step * 100}%`).join(', ')}
  ${SET_HELP}
Stops (each road has some of them; the trip as it is now lists which): ${STOPS.map((s) => s.id).join(', ')}
Crews: ${TRIP_CREWS.map((c) => `${c.id} (${c.name})`).join(', ')}
Enemies: ${FOES.map((_, f) => `${foeId(f)} (${foeName(f)})`).join(', ')}`;

/** A size in words, and how it compares with the one it had. */
function size(by: number, was: number): string {
  const now = by === 0 ? 'its usual size' : `${by > 0 ? '+' : ''}${by}`;
  return by === was ? `as big as it was (${now})` : `${by > was ? 'busier' : 'emptier'} (${now}, from ${was > 0 ? '+' : ''}${was})`;
}

/** The move in `words`, or what is wrong with them. `w`: the world it is for, which a new size is compared with. */
export function readMove(words: readonly string[], w?: World): GmMove | string {
  const [what, a, b, c] = words, k = STOPS.findIndex((s) => s.id === a);
  const whole = (v: string | undefined, lo: number, hi: number): number | null => (v !== undefined && /^[+-]?\d+$/.test(v) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  if (what === 'add') {
    const crew = TRIP_CREWS.findIndex((x) => x.id === a), spot = whole(b, 0, 31);
    return crew < 0 || spot === null ? `add <crew> <spot>.\n${HOW}` : { cheat: { do: 'gmAdd', arg: GM_ARG.add(crew, spot) }, about: { spot }, says: `Put a fight by the road: ${TRIP_CREWS[crew].name.toLowerCase()}` };
  }
  if (what === 'help') {
    const spot = whole(a, 0, 31), crew = TRIP_CREWS.findIndex((x) => x.id === b), help = b === 'none' ? HELP.none : b === 'usual' ? HELP.usual : crew + 1;
    if ((k < 0 && spot === null) || (help === HELP.usual && b !== 'usual')) return `help <stop, or an added crew's spot> <crew, none or usual>.\n${HOW}`;
    const where = spot === null ? stopName(a) : 'a fight by the road', says = help === HELP.none ? `Nobody runs for help at ${where}` : help === HELP.usual ? `Help comes to ${where} as it usually does` : `Someone at ${where} can fetch more: ${TRIP_CREWS[crew].name.toLowerCase()}`;
    return spot === null ? { cheat: { do: 'gmHelp', arg: GM_ARG.help(k, help) }, about: { stop: a }, says } : { cheat: { do: 'gmHelpAt', arg: GM_ARG.help(spot, help) }, about: { spot }, says };
  }
  if (what === 'tune') {
    const f = FOES.findIndex((_, n) => foeId(n) === a), stat = FOE_STATS.findIndex((s) => s.id === b), by = whole(c, -TUNE_STEPS, TUNE_STEPS);
    if (f < 0 || stat < 0 || by === null) return `tune <enemy> <stat> <step>.\n${HOW}`;
    return { cheat: { do: 'gmTune', arg: GM_ARG.tune(f, stat, by) }, about: 'fights', says: `${foeName(f)}: ${b} ${by ? `${by > 0 ? '+' : '-'}${Math.round(Math.abs(by) * FOE_STATS[stat].step * 100)}%` : 'back to usual'}` };
  }
  if (what !== 'reset' && what !== 'skip' && what !== 'scale' && what !== 'replay') return `No move called ${what ?? '(nothing)'}.\n${HOW}`;
  const at = what === 'reset' || what === 'skip' ? whole(a, 0, 31) : null;
  if (at !== null) return { cheat: { do: what === 'reset' ? 'gmReset' : 'gmSkip', arg: GM_ARG.spot(at) }, about: { spot: at }, says: what === 'reset' ? 'Put a fight by the road back as it was' : 'Took away a fight by the road' };
  if (k < 0) return `No stop called ${a ?? '(nothing)'}.\n${HOW}`;
  const about = { stop: a }, name = stopName(a);
  if (what === 'reset') return { cheat: { do: 'gmReset', arg: k }, about, says: `Put ${name} back as it was` };
  if (what === 'skip') return { cheat: { do: 'gmSkip', arg: k }, about, says: `Took everybody out of ${name}` };
  const by = what === 'replay' && b === undefined ? 0 : whole(b, TRIP_MOVES.least, TRIP_MOVES.most);
  if (by === null) return `${what} <stop> <size>, ${TRIP_MOVES.least} to ${TRIP_MOVES.most}.`;
  const was = w?.trip ? stopsNow(w).find((s) => s.k === k)?.size ?? 0 : 0;
  return what === 'scale' ? { cheat: { do: 'gmScale', arg: GM_ARG.stop(k, by) }, about, says: `Made ${name} ${size(by, was)}` } : { cheat: { do: 'gmReplay', arg: GM_ARG.stop(k, by) }, about, says: `Set up ${name} again, ${size(by, was)}` };
}

let scratch: World | null = null;
/** Why the world won't take this move now, or null when it will. Tried on a copy, so a refused one is never sent or logged. */
export function refusal(w: World, m: GmMove): string | null {
  if (!w.trip) return 'The game is not on the trip.';
  if (scratch?.def.id !== w.def.id) scratch = createWorld(1, 1, { room: w.def.id as Room });
  restore(scratch, snapshot(w));
  if (applyCheat(scratch, m.cheat)) return null;
  const stop = typeof m.about === 'object' && 'stop' in m.about ? m.about.stop : null, phase = stop ? stopPhase(w, stop) : -1;
  if (stop && !stopsNow(w).some((x) => x.id === stop)) return `${stopName(stop)} is not on this road. Stops here: ${stopsNow(w).filter((x) => x.spot < 0).map((x) => x.id).join(', ')}.`;
  if (m.cheat.do === 'gmReplay') return 'They have not been there yet.';
  if (m.cheat.do === 'gmTune') return 'Shades are being fought right now. Try again when the town is over.';
  if (m.cheat.do === 'gmAdd') return `Nothing can wait there now. Free spots: ${tripSpots(w).map((s) => s.id).join(', ') || 'none'}.`;
  if (m.cheat.do === 'gmHelp' && stop === 'town') return 'Shades fetch nobody.';
  if (m.cheat.do === 'gmHelp' && !STOPS.find((x) => x.id === stop)?.runner) return 'Nobody runs for help there: the others there wake by themselves. Make it bigger with scale.';
  if (typeof m.about === 'object' && 'spot' in m.about) {
    const { spot } = m.about, s = stopsNow(w).find((x) => x.k === placeAt(w, spot));
    if (!s || (m.cheat.do === 'gmHelpAt' && s.phase === STOP_PHASE.won)) return 'No added crew waits at that spot.';
    if (s.phase === STOP_PHASE.fight) return 'They are fighting there right now.';
  }
  if (phase === STOP_PHASE.fight) return 'They are fighting there right now.';
  if ((m.cheat.do === 'gmScale' || m.cheat.do === 'gmHelp') && phase === STOP_PHASE.won) return 'It is beaten already. Reset it first.';
  return `Somebody is within ${TRIP_MOVES.unseen} u of it and would see it change.`;
}

/** Is somebody of the party at this place? */
function isBy(w: World, m: { x: number; y: number }): boolean { const b = w.bodies; for (let i = 0; i < w.seats.active.length; i++) if (w.seats.active[i] && Math.hypot(b.x[i] - m.x, b.y[i] - m.y) < 12) return true; return false; }
/** May the players be told of this move: have they met what it changed? `fought`: how many fights they have beaten since it was made. */
export function met(w: World, m: GmMove, fought: number): boolean {
  if (!w.trip || m.cheat.do === 'gmReplay') return true;
  const all = stopsNow(w), won = all.filter((s) => s.phase === STOP_PHASE.won), about = m.about;
  if (about === 'fights') return fought > 0;
  if ('spot' in about) return m.cheat.do === 'gmSkip' ? all.some((s) => s.spot === about.spot && isBy(w, s)) : won.some((s) => s.spot === about.spot);
  const s = all.find((x) => x.id === about.stop && x.spot < 0);
  if (!s) return true;
  // (nobody there means beaten at once: that one is met when they have come by)
  if (m.cheat.do === 'gmSkip') return isBy(w, s);
  return s.phase === STOP_PHASE.won;
}
