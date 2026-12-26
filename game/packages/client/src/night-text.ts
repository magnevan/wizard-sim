/** The night camp's prompts (sim night-camp.ts): what the thing you stand at does, on X, and what became of the evening. */
import { CAMP_ACT, MAX_SEATS, NIGHT_PHASE, NS, T, attuneTo, bellAt, cameBy, campThing, cook, elementName, markerOf, nightFire, nightPhase, nightTrouble, packHas, settled, snareAt, stillUp, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const use = (head: string): YardPrompt => ({ head, keys: [{ key: 'x' }] });
const say = (head: string): YardPrompt => ({ head, keys: [] });
const rune = (el: number): string => { const n = elementName(el) as string; return n[0].toUpperCase() + n.slice(1); };
/** s that a night's or a morning's line stays. */
const STAYS = 5;
/** Where each way in is, as you see it. */
const SIDES = ['up the path', 'from the wood on the left', 'from the wood on the right'];
/** u from the fire that the camp still speaks to you. */
const NEAR = 15;

export function nightPrompt(w: World, i: number): YardPrompt | undefined {
  const n = w.night, f = nightFire(w), b = w.bodies;
  if (!n || !f || i < 0 || i >= MAX_SEATS || !w.seats.active[i] || b.downed[i]) return undefined;
  const p = nightPhase(w), t = n.state[NS.t];
  if (p === NIGHT_PHASE.fight) return t < T(STAYS) ? say(woke(w)) : undefined;
  if (p === NIGHT_PHASE.morning) return t < T(STAYS + 2) ? say(n.gift[i] ? `Morning. You have one more ${rune(n.gift[i])} rune` : 'Morning') : undefined;
  const path = markerOf(w.def, 'night-from');
  if (p === NIGHT_PHASE.cold && path && Math.hypot(b.x[i] - path.x, b.y[i] - path.y) < 9) return say('The light is going. You could camp up this path');
  if (p > NIGHT_PHASE.lit || Math.hypot(b.x[i] - f.x, b.y[i] - f.y) > NEAR) return undefined;
  if (nightTrouble(w)) return say('Not while they are after you');
  const at = campThing(w, i), food = packHas(w, 'provisions'), act = n.act[i];
  if (p === NIGHT_PHASE.cold) return !at ? undefined : food ? use(`Make camp (1 of ${food} provisions)`) : say('No provisions to make camp with');
  if (n.bed[i]) return say(stillUp(w) ? 'Waiting for the others to lie down or keep watch' : 'Good night');
  switch (at?.what) {
    case 'fire': return act === CAMP_ACT.cook ? say('You cook for everybody') : cook(w) >= 0 ? say('Supper is on the fire') : food ? use(`Cook: more health for everybody (1 of ${food} provisions)`) : say('No provisions left to cook');
    case 'stone': { const el = attuneTo(w, i); return el ? use(`Attune: one more ${rune(el)} rune`) : say(act === CAMP_ACT.attune ? `Attuned to ${rune(n.el[i])}` : 'Attune: take a rune in your hand first'); }
    case 'lookout': return act === CAMP_ACT.watch ? say(settled(w, i) && stillUp(w) ? 'On watch. Waiting for the others' : 'On watch') : use('Keep watch: they will come a few at a time');
    case 'bed': return use('Sleep');
    case 'side': {
      const k = at.n, bells = packHas(w, 'bell'), snares = packHas(w, 'snare');
      if (!bellAt(w, k) && bells) return use(`Hang a bell here (${bells} left)`);
      if (!snareAt(w, k) && snares) return use(`Lay a snare here (${snares} left)`);
      return bellAt(w, k) || snareAt(w, k) ? use('Take it down again') : say('Nothing left to set here');
    }
  }
  return say(act ? 'Set bells and snares at the stakes, then sleep' : 'Cook, attune at the stone, or keep watch. Then sleep');
}
/** What woke the party, and which way to look. */
function woke(w: World): string {
  const k = cameBy(w), from = SIDES[k];
  if (snareAt(w, k)) return `Something is caught in the snare! They come ${from}`;
  if (bellAt(w, k)) return `The bell! They come ${from}`;
  if (w.night!.act.includes(CAMP_ACT.watch)) return `The watch wakes you. They come ${from}`;
  return 'They are in the camp!';
}
