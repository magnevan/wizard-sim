/**
 * Sets of knobs to try together, a button each on the Tune panel's "Try together" page. They are ordinary tuning: the host turns one on before
 * or during a match, in any room, and it goes to everybody and into the report as the sliders do. (The fights room has a switch
 * of its own, trial-rules.ts, for one player comparing the same fight.) To add one, add it to SETS.
 * why: design/2026-12-31-changes-tried-together
 */
import { findTunable } from '@wizard-sim/sim';

export interface TuneSet {
  name: string;
  /** What plays differently, a line each, for who is about to play it. */
  says: readonly string[];
  /** Knobs by their id (sim tuning.ts) and what they are turned to. */
  set: Readonly<Record<string, number>>;
}

export const SETS: readonly TuneSet[] = [{
  name: 'Side by side',
  says: [
    'Your spells and blows don\'t hurt, push or slow a friend. Fire and ice on the ground still do, and rain still soaks them.',
    'A Blink costs 40 Concentration up to 12 units and more beyond: 60 at 20 units. One you can\'t pay for costs nothing, and a ghost of you shows how far you could go.',
    'The elements of a Blink go off where you land, harder the farther you came. Each enemy they hit gives you 10 Concentration back, up to what the Blink cost, and keeps you from the next Blink for a second, 4 at most.',
    'On the roads each friend brings two more enemies for every five that wait for one wizard, and gives the big ones and the leaders three quarters more health.',
    'Everybody has a tide stone, a round blue chip over the runes. Click it to be the support: half the damage, but your Water and Cold soak, shove and chill half again as much. It takes 3 seconds to turn on or off.',
  ],
  set: { 'friendly.damage': 0, 'friendly.push': 0, 'friendly.control': 0, 'casting.blinkPerU': 2.5, 'casting.blinkCharge': 2, 'casting.blinkBack': 10, 'casting.blinkLock': 1, 'party.crowd': 0.4, 'party.health': 0.75, 'tide.on': 1 },
}];

type Tuning = Readonly<Record<string, number>>;

/** How many of the set's knobs stand as it says in the tuning `map`. */
export const inSet = (map: Tuning, s: TuneSet): number => Object.entries(s.set).filter(([id, v]) => (map[id] ?? findTunable(id)!.def) === v).length;

/** The tuning with the set on, or with its knobs back at the game's own values. The other knobs stay as they are. */
export function withSet(map: Tuning, s: TuneSet, on: boolean): Record<string, number> {
  const out = { ...map };
  for (const id of Object.keys(s.set)) delete out[id];
  return on ? { ...out, ...s.set } : out;
}
