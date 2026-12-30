/** What the old stones ask of a seat (sim stag.ts): take the antlers, and give them back once the stag kneels. And on a land with their story (sim lamps.ts), what is missing for the stag to turn on them. */
import { HOUR, MAX_SEATS, STAG, STAG_PHASE, THING, STOPS, byStag, carriedBy, herdOut, inLamps, inReach, looksHome, markerOf, stagPhase, taleEnded, tooSoon, wayBetween, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const X = [{ key: 'x' }] as const;
const TAKE: YardPrompt = { head: 'Take the antlers', keys: [...X] }, GIVE: YardPrompt = { head: 'Give the stag its antlers', keys: [...X] };
const SOON: YardPrompt = { head: 'It still fights. Hurt it while it lies there', keys: [] };
const DUSK: YardPrompt = { head: 'Nothing runs here yet. It gets dark soon', keys: [] };
const DAY: YardPrompt = { head: 'Nothing runs here by day', keys: [] }, WANTS: YardPrompt = { head: 'They run past. They want something you don\u2019t have', keys: [] };

export function antlersPrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.seats.active[i] || !w.stag || stagPhase(w) === STAG_PHASE.over) return undefined;
  return byStag(w, i) ? GIVE : tooSoon(w, i) ? SOON : inReach(w, i)?.kind === THING.antlers ? TAKE : undefined;
}
/** Once it is whole, all of them look to where they walk next, and it says where that is. */
const homePrompt = (w: World, i: number): YardPrompt | undefined => {
  const m = markerOf(w.def, 'stag');
  return m && looksHome(w) && Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < STAG.ring * 2 ? { head: `They all look towards the town, ${wayBetween(w, 'stag', STOPS.find((s) => s.id === 'town'))} of here`, keys: [] } : undefined;
};
export function stagPrompt(w: World, i: number): YardPrompt | undefined {
  if (i >= 0 && w.seats.active[i] && w.stag && inLamps(w) && stagPhase(w) === STAG_PHASE.over) return homePrompt(w, i);
  if (i < 0 || !w.seats.active[i] || !w.stag || stagPhase(w) === STAG_PHASE.over) return undefined;
  const near = antlersPrompt(w, i);
  if (near) return near;
  const m = markerOf(w.def, 'stag');
  if (!m || !inLamps(w) || taleEnded(w) || stagPhase(w) !== STAG_PHASE.quiet || Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) > STAG.ring) return undefined;
  const light = (w.day?.pos[0] ?? 0) > HOUR.sunset ? DUSK : DAY;
  for (let s = 0; s < MAX_SEATS; s++) if (carriedBy(w, s)?.kind === THING.antlers) return herdOut(w) ? undefined : light;
  return herdOut(w) ? WANTS : light;
}
