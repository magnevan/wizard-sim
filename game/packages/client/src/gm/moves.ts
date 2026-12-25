/**
 * The game master's moves as words, the way Claude types them (scripts/gm.mjs): read into the cheat that makes each
 * (sim cheats.ts, trip.ts moves), tried on a copy of the world first, and said back in plain words for the panel.
 */
import {
  ARCHETYPES, FOES, FOE_STATS, GM_ARG, STOPS, TRIP_CREWS, TRIP_MOVES, TUNE_STEPS, applyCheat, createWorld, restore, snapshot, stopPhase, stopsNow, STOP_PHASE, tripSpots,
  type Cheat, type Room, type World,
} from '@wizard-sim/sim';

export const STOP_NAMES: Record<string, string> = { camp: 'the woodcutters\' camp', ambush: 'the cart on the road', town: 'the shadow town', village: 'the village' };
export const stopName = (id: string): string => STOP_NAMES[id] ?? TRIP_CREWS.find((c) => c.id === id)?.name ?? id;
const foeId = (f: number): string => ARCHETYPES[FOES[f]].id;
export const foeName = (f: number): string => ARCHETYPES[FOES[f]].name;

/** What a move is about, for when the players may be told of it: a stop, a spot by the road, or every fight. */
export type About = { stop: string } | { spot: number } | 'fights';
export interface GmMove { cheat: Cheat; about: About; says: string }

const HOW = `Moves:
  reset <stop>               it comes back as built
  skip <stop>                nobody waits there
  scale <stop> <size>        ${TRIP_MOVES.least} to ${TRIP_MOVES.most}, 0 as built; +1 is what one more friend would bring
  replay <stop> [size]       only when a player asks: laid again, and the party stands at its start
  add <crew> <spot>          a crew waits by the road
  tune <enemy> <stat> <step> -${TUNE_STEPS} to ${TUNE_STEPS}, 0 its own; one step is ${FOE_STATS.map((s) => `${s.id} ${s.step * 100}%`).join(', ')}
Stops: ${STOPS.map((s) => s.id).join(', ')}
Crews: ${TRIP_CREWS.map((c) => `${c.id} (${c.name})`).join(', ')}
Enemies: ${FOES.map((_, f) => `${foeId(f)} (${foeName(f)})`).join(', ')}`;

const size = (by: number): string => (by === 0 ? 'its usual size' : by > 0 ? `busier (${by} of ${TRIP_MOVES.most})` : `emptier (${-by} of ${-TRIP_MOVES.least})`);

/** The move in `words`, or what is wrong with them. */
export function readMove(words: readonly string[]): GmMove | string {
  const [what, a, b, c] = words, k = STOPS.findIndex((s) => s.id === a);
  const whole = (v: string | undefined, lo: number, hi: number): number | null => (v !== undefined && /^[+-]?\d+$/.test(v) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  if (what === 'add') {
    const crew = TRIP_CREWS.findIndex((x) => x.id === a), spot = whole(b, 0, 31);
    return crew < 0 || spot === null ? `add <crew> <spot>.\n${HOW}` : { cheat: { do: 'gmAdd', arg: GM_ARG.add(crew, spot) }, about: { spot }, says: `Put a fight by the road: ${TRIP_CREWS[crew].name.toLowerCase()}` };
  }
  if (what === 'tune') {
    const f = FOES.findIndex((_, n) => foeId(n) === a), stat = FOE_STATS.findIndex((s) => s.id === b), by = whole(c, -TUNE_STEPS, TUNE_STEPS);
    if (f < 0 || stat < 0 || by === null) return `tune <enemy> <stat> <step>.\n${HOW}`;
    return { cheat: { do: 'gmTune', arg: GM_ARG.tune(f, stat, by) }, about: 'fights', says: `${foeName(f)}: ${b} ${by ? `${by > 0 ? '+' : '-'}${Math.round(Math.abs(by) * FOE_STATS[stat].step * 100)}%` : 'back to usual'}` };
  }
  if (what !== 'reset' && what !== 'skip' && what !== 'scale' && what !== 'replay') return `No move called ${what ?? '(nothing)'}.\n${HOW}`;
  if (k < 0) return `No stop called ${a ?? '(nothing)'}.\n${HOW}`;
  const about = { stop: a }, name = stopName(a);
  if (what === 'reset') return { cheat: { do: 'gmReset', arg: k }, about, says: `Put ${name} back as it was` };
  if (what === 'skip') return { cheat: { do: 'gmSkip', arg: k }, about, says: `Took everybody out of ${name}` };
  const by = what === 'replay' && b === undefined ? 0 : whole(b, TRIP_MOVES.least, TRIP_MOVES.most);
  if (by === null) return `${what} <stop> <size>, ${TRIP_MOVES.least} to ${TRIP_MOVES.most}.`;
  return what === 'scale' ? { cheat: { do: 'gmScale', arg: GM_ARG.stop(k, by) }, about, says: `Made ${name} ${size(by)}` } : { cheat: { do: 'gmReplay', arg: GM_ARG.stop(k, by) }, about, says: `Set up ${name} again, ${size(by)}` };
}

let scratch: World | null = null;
/** Why the world won't take this move now, or null when it will. Tried on a copy, so a refused one is never sent or logged. */
export function refusal(w: World, m: GmMove): string | null {
  if (!w.trip) return 'The game is not on the trip.';
  if (scratch?.def.id !== w.def.id) scratch = createWorld(1, 1, { room: w.def.id as Room });
  restore(scratch, snapshot(w));
  if (applyCheat(scratch, m.cheat)) return null;
  const stop = typeof m.about === 'object' && 'stop' in m.about ? m.about.stop : null, phase = stop ? stopPhase(w, stop) : -1;
  if (m.cheat.do === 'gmReplay') return 'They have not been there yet.';
  if (m.cheat.do === 'gmTune') return 'Shades are being fought right now. Try again when the town is over.';
  if (m.cheat.do === 'gmAdd') return `Nothing can wait there now. Free spots: ${tripSpots(w).map((s) => s.id).join(', ') || 'none'}.`;
  if (phase === STOP_PHASE.fight) return 'They are fighting there right now.';
  if (m.cheat.do === 'gmScale' && phase === STOP_PHASE.won) return 'It is beaten already. Reset it first.';
  return `Somebody is within ${TRIP_MOVES.unseen} u of it and would see it change.`;
}

/** May the players be told of this move: have they met what it changed? `was`: how many fights had been beaten when it was made. */
export function met(w: World, m: Pick<GmMove, 'about' | 'cheat'>, was: number): boolean {
  if (!w.trip || m.cheat.do === 'gmReplay') return true;
  const all = stopsNow(w), won = all.filter((s) => s.phase === STOP_PHASE.won), about = m.about;
  if (about === 'fights') return won.length > was;
  if ('spot' in about) return won.some((s) => s.spot === about.spot);
  const s = all.find((x) => x.id === about.stop && x.spot < 0);
  if (!s) return true;
  // (nobody there means beaten at once: that one is met when they have come by)
  if (m.cheat.do === 'gmSkip') { const b = w.bodies; for (let i = 0; i < w.seats.active.length; i++) if (w.seats.active[i] && Math.hypot(b.x[i] - s.x, b.y[i] - s.y) < 12) return true; return false; }
  return s.phase === STOP_PHASE.won;
}
export const beaten = (w: World): number => stopsNow(w).filter((s) => s.phase === STOP_PHASE.won).length;
