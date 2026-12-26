/** Making camp (sim night-camp.ts): asking the others, what the thing you stand at does, on X, and what became of the evening. */
import { CAMP_ACT, CAMP_NO, HOUR, MAX_SEATS, NIGHT_PHASE, NS, T, asked, attuneTo, bellAt, cameBy, campAsker, campThing, cook, elementName, nightFire, nightPhase, nightSide, nightTrouble, packHas, settled, snareAt, stillUp, yetToSay, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const use = (head: string): YardPrompt => ({ head, keys: [{ key: 'x' }] });
const say = (head: string): YardPrompt => ({ head, keys: [] });
const rune = (el: number): string => { const n = elementName(el) as string; return n[0].toUpperCase() + n.slice(1); };
/** s that a night's or a morning's line stays. */
const STAYS = 5;
/** Where a way in is, as you see it from the fire: eighths of a turn, from the right on round by the bottom of the screen. */
const SIDES = ['the right', 'the lower right', 'below', 'the lower left', 'the left', 'the upper left', 'above', 'the upper right'];
function sideOf(w: World, k: number): string {
  const f = nightFire(w)!, m = nightSide(w, k);
  return `from ${SIDES[(Math.round((Math.atan2(m.y - f.y, m.x - f.x) / (2 * Math.PI)) * 8) + 8) % 8]}`;
}
/** u from the fire that the camp still speaks to you. */
const NEAR = 15;
/** Hours from sunset on that the road says you could camp. */
const GOING = 0.25;
const NO: Record<number, string> = {
  [CAMP_NO.fight]: 'Not while they are after you', [CAMP_NO.near]: 'Something is too near to sleep here', [CAMP_NO.village]: 'Too near the houses. Camp out in the wild',
  [CAMP_NO.ground]: 'No room for a camp here', [CAMP_NO.food]: 'No provisions to make camp with', [CAMP_NO.camp]: 'Your camp is still up. It packs up once everybody has left it', [CAMP_NO.slept]: 'You have only just slept. Go on a little first',
};

/** Asking for a camp, a friend who asks for one, and why there is none here. */
export function askPrompt(w: World, i: number): YardPrompt | undefined {
  if (!w.night || !w.seats.active[i]) return undefined;
  const st = w.night.state, by = campAsker(w), left = yetToSay(w);
  if (by === i) return { head: `You want to camp here. Waiting for ${left > 1 ? `${left} friends` : 'your friend'} to agree`, keys: [] };
  if (by >= 0 && asked(w, i)) return w.night.yes[i] ? say('Waiting for everybody to agree') : { head: `${w.seats.active.reduce((n, a) => n + a, 0) > 2 ? 'A' : 'Your'} friend wants to make camp. Agree?`, keys: [{ key: 'c' }] };
  return st[NS.says] && st[NS.told] === i + 1 ? say(NO[st[NS.no]] ?? '') : undefined;
}

export function nightPrompt(w: World, i: number): YardPrompt | undefined {
  const n = w.night, b = w.bodies;
  if (!n || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const f = nightFire(w), p = nightPhase(w), t = n.state[NS.t];
  if (b.downed[i]) return undefined;
  if (!f) {
    const hour = w.day?.pos[0] ?? 0, food = packHas(w, 'provisions');
    return hour >= HOUR.sunset && hour < HOUR.sunset + GOING && food && !w.enc.state[1] ? { head: `The light is going. Make camp? (1 of ${food} provisions)`, keys: [{ key: 'c' }] } : undefined;
  }
  if (p === NIGHT_PHASE.fight) return t < T(STAYS) ? say(woke(w)) : undefined;
  if (p === NIGHT_PHASE.morning) return t < T(STAYS + 2) ? say(n.gift[i] ? `Morning. You have one more ${rune(n.gift[i])} rune` : 'Morning') : undefined;
  if (p > NIGHT_PHASE.lit || Math.hypot(b.x[i] - f.x, b.y[i] - f.y) > NEAR) return undefined;
  if (nightTrouble(w)) return say('Not while they are after you');
  const at = campThing(w, i), food = packHas(w, 'provisions'), act = n.act[i];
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
  const k = cameBy(w), from = sideOf(w, k);
  if (snareAt(w, k)) return `Something is caught in the snare! They come ${from}`;
  if (bellAt(w, k)) return `The bell! They come ${from}`;
  if (w.night!.act.includes(CAMP_ACT.watch)) return `The watch wakes you. They come ${from}`;
  return 'They are in the camp!';
}
