/**
 * The sword's, the maul's, the spear's and the whip's blows, one sound for each place in a chain of three (sim FRONT.chain): mixed by Astra, by ear.
 * A blow that lands is all impact, pitched where a phone's speaker can play it (600 to 3000 Hz), with no swing under it.
 * why: design/2027-01-01-three-blows-three-sounds
 */
import { composeHit, type ElementName, type Layer, type Plan } from './recipes';
import type { Rand } from './variation';
import { takeOf, type Family } from './vary';

export type BlowWeapon = 'sword' | 'maul' | 'spear' | 'whip';
/** A part: its clips, gain, and where it isn't the usual, its rate and how long after the blow (s) it comes. */
type Part = readonly [clips: Family, gain: number, rate?: number, at?: number];
type Three = readonly [readonly Part[], readonly Part[], readonly Part[]];
const every = (parts: readonly Part[]): Three => [parts, parts, parts];

const BLOWS: Readonly<Record<BlowWeapon, Three>> = {
  sword: [[['blow-cut', 0.86]], [['blow-return', 0.85]], [['blow-cleave', 0.98]]],
  maul: [[['blow-smash', 0.73]], [['blow-cross', 0.76]], [['blow-crush', 0.94]]],
  spear: [[['blow-thrust', 0.9]], [['blow-jab', 0.86]], [['blow-lunge', 0.83]]],
  whip: [[['blow-crack', 0.81]], [['blow-snap', 0.78]], [['blow-whipcrack', 0.83]]],
};

/** What each of the three blows carries. An element that isn't here lands as it does from any weapon. */
const CARRIED: Partial<Record<ElementName, Three>> = {
  sigil: every([]),
  earth: [[['blow-chips', 0.34, 1, 0.069]], [['blow-chips', 0.38, 1, 0.078]], [['blow-scatter', 0.48, 1, 0.105]]],
  lightning: every([['arc-hop', 0.29, 1, 0.069], ['arc-hop', 0.18, 1.08, 0.127]]),
  fire: [[['blow-catch', 0.235, 1, 0.057]], [['blow-catch', 0.245, 1, 0.062]], [['blow-catch', 0.315, 1, 0.084]]],
};
/** Over the mix Astra made them in, where the game's other sounds lie this much lower. */
const LOUD = 1.6;
const KILLS: Part = ['arrow-body', 0.19, 1, 0.067];

const layer = ([clips, gain, rate = 1, at = 0]: Part, rand: Rand): Layer => ({ clip: takeOf(clips, rand), gain: gain * LOUD, rate, at, attack: 0.002, hold: 0, release: 0.06 });
const PLACE = ['first', 'back', 'last'] as const;

/** That blow landing, with the lead element it spends (`null` and Sigil are bare steel). */
export function composeBlow(weapon: BlowWeapon, at: number, el: ElementName | null, amount: number, kills: boolean, rand: Rand = Math.random): Plan {
  const own = CARRIED[el ?? 'sigil']?.[at], parts = [...BLOWS[weapon][at], ...(own ?? []), ...(kills ? [KILLS] : [])];
  return { name: `blow:${weapon}:${PLACE[at]}:${el ?? 'plain'}`, wet: 0, layers: [...parts.map((p) => layer(p, rand)), ...(own ? [] : composeHit(el, amount, rand, false).layers)] };
}
