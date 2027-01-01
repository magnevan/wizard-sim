/**
 * The sword's and the maul's blows, one sound for each place in a chain of three (sim FRONT.chain): mixed by Astra, by ear.
 * why: design/2027-01-01-three-blows-three-sounds
 */
import { composeHit, type ElementName, type Layer, type Plan } from './recipes';
import type { Rand } from './variation';
import { takeOf, type Family } from './vary';

export type BlowWeapon = 'sword' | 'maul';
/** A part: its clips, gain, and where it isn't the usual, its rate and how long after the blow (s) it comes. */
type Part = readonly [clips: Family, gain: number, rate?: number, at?: number];
type Three = readonly [readonly Part[], readonly Part[], readonly Part[]];
const every = (parts: readonly Part[]): Three => [parts, parts, parts];
/** `air`: the swing, low under the hit. One that meets nobody is the plain `move:miss`. */
interface Blow { readonly air: Part; readonly hit: readonly Part[] }

const BLOWS: Readonly<Record<BlowWeapon, readonly [Blow, Blow, Blow]>> = {
  sword: [
    { air: ['blow-flick', 0.218, 1.05], hit: [['blow-cut', 0.59], ['punch-heavy', 0.41, 1, 0.009]] },
    { air: ['blow-back', 0.194, 1.05], hit: [['blow-return', 0.58], ['thud', 0.63, 0.94, 0.017]] },
    { air: ['blow-rush', 0.177, 1.09], hit: [['blow-cleave', 0.64], ['punch-heavy', 0.56, 1, 0.024]] },
  ],
  maul: [
    { air: ['blow-haul', 0.197], hit: [['blow-smash', 0.58], ['thud', 0.41, 1, 0.01]] },
    { air: ['blow-back', 0.245, 0.91], hit: [['blow-cross', 0.63], ['punch-heavy', 0.4, 1, 0.021]] },
    { air: ['blow-rush', 0.255], hit: [['blow-crush', 0.74], ['punch-heavy', 0.59, 0.93, 0.047]] },
  ],
};
/** What each of the three blows carries. An element that isn't here lands as it does from any weapon. */
const CARRIED: Partial<Record<ElementName, Three>> = {
  sigil: every([]),
  earth: [[['blow-chips', 0.34, 1, 0.069]], [['blow-chips', 0.38, 1, 0.078]], [['blow-scatter', 0.48, 1, 0.105]]],
  lightning: every([['arc-hop', 0.29, 1, 0.069], ['arc-hop', 0.18, 1.08, 0.127]]),
  fire: [[['blow-ember', 0.37, 1, 0.052]], [['blow-ember', 0.375, 1, 0.055]], [['blow-flare', 0.43, 1, 0.037]]],
};
/** Over the mix Astra made them in, where the game's other sounds lie this much lower. */
const LOUD = 1.6;
const KILLS: Part = ['arrow-body', 0.32, 1, 0.067];

const layer = ([clips, gain, rate = 1, at = 0]: Part, rand: Rand): Layer => ({ clip: takeOf(clips, rand), gain: gain * LOUD, rate, at, attack: 0.002, hold: 0, release: 0.06 });
const PLACE = ['first', 'back', 'last'] as const;

/** The swing under a hit: of the chain's blow `at`, 0 to 2. */
export const composeBlowAir = (weapon: BlowWeapon, at: number, rand: Rand = Math.random): Plan =>
  ({ name: `blow:air:${weapon}:${PLACE[at]}`, wet: 0, layers: [layer(BLOWS[weapon][at].air, rand)] });

/** That blow landing, with the lead element it spends (`null` and Sigil are bare steel). */
export function composeBlow(weapon: BlowWeapon, at: number, el: ElementName | null, amount: number, kills: boolean, rand: Rand = Math.random): Plan {
  const own = CARRIED[el ?? 'sigil']?.[at], parts = [...BLOWS[weapon][at].hit, ...(own ?? []), ...(kills ? [KILLS] : [])];
  return { name: `blow:${weapon}:${PLACE[at]}:${el ?? 'plain'}`, wet: 0, layers: [...parts.map((p) => layer(p, rand)), ...(own ? [] : composeHit(el, amount, rand, false).layers)] };
}
