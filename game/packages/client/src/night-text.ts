/** Making camp (sim night-camp.ts): the few words it takes. What there is to do by the fire is the camp's own panel (camp-panel.ts). */
import { CAMP_NO, HOLD, HOUR, MAX_SEATS, NIGHT, NIGHT_PHASE, NS, asked, campAsker, nightFire, nightPhase, nightTrouble, packHas, staysUp, trapAt, trapBy, yetToSay, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** Hours from sunset on that the road says you could camp. */
const GOING = 0.25;
const NO: Record<number, string> = {
  [CAMP_NO.fight]: 'Not in a fight', [CAMP_NO.near]: 'Too close to enemies', [CAMP_NO.village]: 'Too close to the houses',
  [CAMP_NO.ground]: 'No room here', [CAMP_NO.food]: 'No provisions left', [CAMP_NO.camp]: 'You have a camp already', [CAMP_NO.slept]: 'You have only just slept',
};

/** Asking for a camp, a friend who asks for one, and why there is none here. */
export function askPrompt(w: World, i: number): YardPrompt | undefined {
  const n = w.night;
  if (!n || !w.seats.active[i]) return undefined;
  const st = n.state, by = campAsker(w);
  if (n.hold[i] === HOLD.camp) return st[NS.no] ? { head: NO[st[NS.no]] ?? '', keys: [] } : { head: 'Camp here', keys: [{ key: 'lmb' }] };
  if (by >= 0 && asked(w, i)) return n.yes[i] ? { head: `Waiting for ${yetToSay(w) > 1 ? 'the others' : 'your friend'}`, keys: [] } : { head: 'Make camp here?', keys: [{ key: 'c' }] };
  return st[NS.says] && st[NS.told] === i + 1 ? { head: NO[st[NS.no]] ?? '', keys: [] } : undefined;
}

/** The key that makes camp as the light goes, the one that takes up what was set, and the one that sits you down by the fire. */
export function nightPrompt(w: World, i: number): YardPrompt | undefined {
  const n = w.night, b = w.bodies;
  if (!n || i < 0 || i >= MAX_SEATS || !w.seats.active[i] || b.downed[i]) return undefined;
  const f = nightFire(w), hour = w.day?.pos[0] ?? 0;
  if (!f) return nightPhase(w) === NIGHT_PHASE.cold && hour >= HOUR.sunset && hour < HOUR.sunset + GOING && packHas(w, 'provisions') && !w.enc.state[1] ? { head: 'Make camp', keys: [{ key: 'c' }] } : undefined;
  const k = trapBy(w, i);
  if (k >= 0 && n.dark[0] <= 0.3) return { head: trapAt(w, k)!.bell ? 'Take up the bells' : 'Take up the snare', keys: [{ key: 'x' }] };
  if (nightPhase(w) !== NIGHT_PHASE.lit || n.sit[i] || n.hold[i] || n.dark[0] > 0.3 || nightTrouble(w) || Math.hypot(b.x[i] - f.x, b.y[i] - f.y) > NIGHT.settles) return undefined;
  return { head: staysUp(w) ? 'Settle by the fire, or walk off and stay up' : 'Settle by the fire', keys: [{ key: 'c' }] };
}
