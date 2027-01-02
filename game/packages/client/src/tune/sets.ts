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

const WITHOUT_CASTERS = {
  'hunt.block': 12, 'hunt.round': 1, 'hunt.ring': 1, 'hunt.big': 2.5, 'hunt.bend': 25, 'enemy.dead-knight.charge.damage': 13, 'enemy.cult-bruiser.charge.damage': 7,
  'casting.blinkPerU': 2.5, 'casting.blinkStops': 2, 'casting.blinkCharge': 2, 'casting.blinkBack': 10, 'casting.blinkLock': 1, 'casting.blinkLockPace': 0.7,
};

/**
 * The rules of the plan for combat that are ready to play, together: enemies who get round you, and a Blink that costs more to flee with and pays to charge with.
 * Also a trial of the fights room (trial-rules.ts), whose ratings are kept under its id: once somebody has rated by it, other values need a trial with another id. why: design/2027-01-01-new-combat-as-one-switch
 */
export const NEW_COMBAT: TuneSet = {
  name: 'New combat',
  says: [
    'Goblins, skeletons and other small ones get all the way round you before they close in. Archers spread round you too, and read a circle: turn back or stop just before they shoot, and they miss.',
    'Dead knights and cult bruisers come from different sides. Their charge keeps them coming, turns a little after you and mostly strikes, for half the harm.',
    'Each caster has one job. Fire puts a burning wall across your way, which spares his own side. Cold sends a cloud after you that slows you, and hurts if you stay in it. Life mends the big ones. Shield carries a wide glass in front of the archers. A necromancer calls up the skeletons and knights you have beaten, and when he falls they all drop. Arcane undoes what any of them has cast.',
    'Extra Cold makes enemies stay slowed for longer, 20 seconds at most instead of 10. It slows them no more than a full chill does, and freezes no longer.',
    'A Blink costs 40 Concentration up to 12 units and more beyond: 60 at 20 units. Rock, walls and big enemies stop it. One that can\'t go costs nothing, and a ghost of you shows how far you could go.',
    'The elements of a Blink go off where you land, harder the farther you came. Each enemy they hit gives you 10 Concentration back, up to what the Blink cost, and keeps you from the next Blink for a second, 4 at most. Until then you walk at 0.7 times your speed.',
  ],
  set: { ...WITHOUT_CASTERS, 'status.chillMax': 2, 'casters.trades': 1, 'hunt.run.shaman': 5, 'hunt.run.cult-priest': 5, 'hunt.run.necromancer': 5 },
};
/** The same with casters and chill as the game has them: what the first ratings of it were made by (trial-rules.ts). */
export const NEW_COMBAT_1 = WITHOUT_CASTERS;

export const SETS: readonly TuneSet[] = [NEW_COMBAT, {
  name: 'Side by side',
  says: [
    'A Blink costs 40 Concentration up to 12 units and more beyond: 60 at 20 units. One you can\'t pay for costs nothing, and a ghost of you shows how far you could go.',
    'The elements of a Blink go off where you land, harder the farther you came. Each enemy they hit gives you 10 Concentration back, up to what the Blink cost, and keeps you from the next Blink for a second, 4 at most.',
    'On the roads each friend brings two more enemies for every five that wait for one wizard, and gives the big ones and the leaders three quarters more health.',
    'Everybody has a tide stone, a round blue chip over the runes. Click it to be the support: half the damage, but your Water and Cold soak, shove and chill half again as much. It takes 3 seconds to turn on or off.',
  ],
  set: { 'casting.blinkPerU': 2.5, 'casting.blinkCharge': 2, 'casting.blinkBack': 10, 'casting.blinkLock': 1, 'party.crowd': 0.4, 'party.health': 0.75, 'tide.on': 1 },
}];

type Tuning = Readonly<Record<string, number>>;

/** How many of the set's knobs stand as it says in the tuning `map`. */
export const inSet = (map: Tuning, s: TuneSet): number => Object.entries(s.set).filter(([id, v]) => (map[id] ?? findTunable(id)!.def) === v).length;

/** The other sets that are on, also with some of their knobs turned further. Several can be: what they share, they turn alike (a test sees to it). */
export const othersOn = (map: Tuning, s: TuneSet): TuneSet[] =>
  SETS.filter((o) => o !== s && Object.keys(o.set).every((id) => (map[id] ?? findTunable(id)!.def) !== findTunable(id)!.def));

/** The tuning with the set on, or with its knobs back at the game's own values, but for those another set that is on has turned too. The other knobs stay as they are. */
export function withSet(map: Tuning, s: TuneSet, on: boolean): Record<string, number> {
  const out = { ...map }, kept = on ? [] : othersOn(map, s).flatMap((o) => Object.keys(o.set));
  for (const id of Object.keys(s.set)) if (!kept.includes(id)) delete out[id];
  return on ? { ...out, ...s.set } : out;
}
