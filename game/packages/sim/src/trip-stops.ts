/**
 * Who waits along the roads through generated land (trip.ts runs them). Each stop is data: who stands at which marker, in which
 * crew, what wakes a crew and what each of them does. A road has the stops whose markers its room has, so what a road is about is
 * the generator's to pick (tools/wilds/roads.mjs), and a new encounter is an entry here and a layout there (tools/wilds/places.mjs).
 */
import { ARCH } from './archetypes';
import { EL } from './elements';
import { furrowStops } from './furrow-tale';
import { oathStops } from './oath-tale';
import { bellStops } from './bell-tale';
import { TALES, type Lead, type Tale } from './land-tales';
import type { MomentName } from './moment';

/** How a stop stands, the first of its STOP_SLOTS slots in w.trip.stops (trip.ts SS): nobody laid there yet, laid, fighting, beaten. */
export const STOP_PHASE = { ahead: 0, laid: 1, fight: 2, won: 3 } as const, STOP_SLOTS = 14;
/** The slot that is 1 once the stop has been fought. */
export const STOP_MET = 7;
/** What wakes a crew: a wizard this near one of them, or one of them hurt. */
export interface Crew {
  readonly sees: number;
  /** Or a wizard this near the stop's middle. */
  readonly near?: number;
  /** Or another crew that has been up for so many s; `heard`: only if one of that crew still stands. */
  readonly follows?: { readonly crew: number; readonly secs: number; readonly heard?: boolean };
  /** They aren't there at first. They come when something wakes them (`follows`), or else when the runner fetches them: at the first of these markers that is on nobody's screen (trip.ts farFrom). */
  readonly comes?: readonly string[];
  /** They aren't there at first, and come up out of the ground at their own places when something wakes them. */
  readonly rises?: boolean;
  /** Those of them who have fallen come again every so many s, `most` times in all, while one of `by` (numbers in `who`) stands; with nobody in `by`, whatever happens. */
  readonly again?: {
    readonly every: number; readonly most: number; readonly by: readonly number[];
    /** They never run out while one of `by` stands: each time so many more come than the last, up to so many at the stop at once, and one more for each friend. He keeps his ground, and once he falls so do all of BOUND. `most` counts for nothing then. */
    readonly binds?: { readonly grows: number; readonly crowd: number };
  };
  /** The stop they come from: with that one beaten there is nobody to fetch. */
  readonly from?: string;
  /** Until they notice, they walk their round about the stop's middle (TRIP.round), or to and fro along the markers `<walks>-<n>`. */
  readonly rounds?: boolean;
  readonly walks?: string;
  /** On that walk they carry something between them: the first four in `who` at its corners, whoever else walks with it behind (trip.ts loadNow). */
  readonly carries?: boolean;
  /** They lie in wait: nothing of them moves until they notice. */
  readonly hides?: boolean;
}
/** What somebody does besides coming at you: goes round to your other side in the fight; until then, keeps hitting at what lies at their marker; walks beside the sledge (carried.ts). */
export const ROUND_YOU = 1, WORKS = 2, BESIDE = 4;
/** At a marker, of an archetype, in a crew; what they do (ROUND_YOU, WORKS, BESIDE); and the element they cast (casters.ts). */
export type Place = readonly [at: string, arch: number, crew: number, does?: number, el?: number];
/** Number `n` in `who` is of another archetype, and casts `el`. */
export type Swap = readonly [n: number, arch: number, el?: number];
export interface Stop {
  readonly id: string;
  /** What a game master calls it. */
  readonly name: string;
  /** Its middle. The marker `before-<id>` is where the party gets up again. */
  readonly at: string;
  readonly crews: readonly Crew[];
  readonly who: readonly Place[];
  /** For each friend past the first wizard, beside the marker. */
  readonly more: readonly Place[];
  /** The runner: his number in `who`, where he runs, and the crew he wakes there. (Never one a smaller stop leaves at home: comers.) */
  readonly runner?: { readonly n: number; readonly to: string; readonly wakes: number };
  /** Those who stand with the party there. They can't be killed. */
  readonly with?: readonly (readonly [at: string, arch: number])[];
  /** People who come out once it is beaten, at the markers `<out>-<n>`. */
  readonly out?: string;
  /** Others who can stand there instead, one list for each other cast: a number in `who`, and who that is now, or which element they cast. Places, crews and jobs stay (cast). */
  readonly or?: readonly (readonly Swap[])[];
  /** Not on the road: a party can pass it by. */
  readonly offRoad?: boolean;
  /** The one in `who` whose wounds the dead round him take, and how that ends. */
  readonly warded?: Warded;
  /** Until they notice anybody, they all stand with their faces to this marker. */
  readonly faces?: string;
  /** The one in `who` who has a name in this land's story. */
  readonly leads?: Lead;
}
/**
 * While any of the dead of his stop stands, what would hurt him hurts the nearest of them. With a round of them beaten he is open for
 * `open` s, or until he is down to that round's share `to` of his health, and then calls the next, who come up out of the ground (a crew
 * that `rises` and follows nobody; the first may follow another). `friends` is how many more come for each friend (none in the first, where `more` has them),
 * and for each step the road before has made the stop bigger, `steps` of one for a round whose dead are strong (all of it unset); `says` what he says once the round
 * is beaten, and with `mends` he holds a beam of Life on the worst hurt of them now and then (trip.ts MENDS), and says that. With no more than
 * `then.left` of it standing, and one for each friend, the round's second crew comes. After the last he has only his own magic (trip.ts lastStand). With every
 * wizard past `away` u from him, and none of the dead within `chase` u of one, the round is whole again after `every` s, the last one too, so walking off
 * wins nothing. Everybody stands still as he calls (`moment`). `health`: times his kind's own.
 * why: design/2026-12-28-the-necromancer-in-three-rounds, design/2026-12-30-the-necromancer-mends-his-knights
 */
export interface Warded { readonly by: number; readonly open: number; readonly health: number; readonly away: number; readonly chase: number; readonly every: number; readonly rounds: readonly WardedRound[] }
export interface WardedRound { readonly crew: number; readonly to: number; readonly friends: number; readonly steps?: number; readonly mends?: string; readonly then?: { readonly crew: number; readonly left: number; readonly friends: number }; readonly says: string; readonly moment: MomentName }
/** `n` of the dead who lie at the markers `<id>-grave-<n>`, in a crew. */
const rising = (id: string, n: number, crew: number): Place[] => Array.from({ length: n }, (_, k) => [`${id}-grave-${k}`, ARCH.skeleton, crew, k % 3 === 2 ? ROUND_YOU : 0]);
/** Who falls with the one who holds them up (Crew.again binds). */
export const BOUND: readonly number[] = [ARCH.skeleton];
const GUARD = 0, CAMP = 1;
/** Where the goblins at the gate come from. */
const HOLD_FROM = ['hold-from-0', 'hold-from-1', 'hold-from-2', 'hold-from-3'];
/** Every stop there is. (A world's state goes by their order: add at the end of a kind's list, and keep who is where in `who`.) */
export const STOPS: readonly Stop[] = [
  {
    // by the road, felling trees for the camp's fires. Their lookout runs for those who haul the logs
    id: 'cutters', at: 'cutters', name: 'the woodcutters', crews: [{ sees: 8 }, { sees: 8, comes: ['way-6', 'way-7'] }],
    runner: { n: 3, to: 'way-6', wakes: 1 },
    who: [
      ['cut-0', ARCH.swarmer, 0, WORKS], ['cut-1', ARCH.grabber, 0, WORKS | ROUND_YOU], ['cut-2', ARCH.swarmer, 0, WORKS], ['watch', ARCH.caster, 0],
      ['cut-0', ARCH.shieldbearer, 1], ['cut-1', ARCH.swarmer, 1], ['cut-2', ARCH.grabber, 1, ROUND_YOU],
    ],
    or: [[[4, ARCH.wheeler], [6, ARCH.caster]], [[0, ARCH.firepot], [5, ARCH.firepot]], [[5, ARCH.beekeeper]]],
    more: [['cut-3', ARCH.swarmer, 0, WORKS], ['cut-1', ARCH.caster, 1]],
  },
  {
    // in the woods inside the road's bend, on the track that cuts across it: who follows the road never has to come here
    id: 'camp', at: 'fire', name: 'the camp in the woods', offRoad: true, crews: [{ sees: 11, rounds: true }, { sees: 8, follows: { crew: GUARD, secs: 3, heard: true } }],
    who: [
      ['guard-0', ARCH.swarmer, GUARD], ['guard-1', ARCH.shieldbearer, GUARD],
      ['camp-0', ARCH.swarmer, CAMP], ['camp-1', ARCH.grabber, CAMP, ROUND_YOU], ['shaman', ARCH.shaman, CAMP], ['camp-3', ARCH.grabber, CAMP, ROUND_YOU], ['camp-4', ARCH.caster, CAMP], ['camp-5', ARCH.swarmer, CAMP],
      ['camp-drum', ARCH.wardrum, CAMP],
    ],
    or: [[[2, ARCH.drummer], [6, ARCH.firepot]], [[7, ARCH.boltcart], [4, ARCH.shaman, EL.fire]], [[5, ARCH.carrier], [4, ARCH.shaman, EL.cold]], [[6, ARCH.beekeeper]]],
    more: [['camp-6', ARCH.swarmer, CAMP], ['chief', ARCH.brute, CAMP]],
  },
  {
    // out of sight until you are at the cart: some come down the road at you, then the others from the side. One of those runs up the road for the rest
    id: 'ambush', at: 'trap', name: 'the cart on the road', crews: [{ sees: 5, near: 6, hides: true }, { sees: 5, follows: { crew: 0, secs: 1 }, hides: true }, { sees: 8, comes: ['way-13', 'way-14'], from: 'camp' }],
    runner: { n: 0, to: 'way-12', wakes: 2 },
    who: [
      ['trap-3', ARCH.swarmer, 1], ['trap-4', ARCH.swarmer, 1, ROUND_YOU], ['trap-5', ARCH.grabber, 1, ROUND_YOU], ['trap-0', ARCH.shieldbearer, 0], ['trap-1', ARCH.caster, 0], ['trap-2', ARCH.grabber, 0],
      ['trap-0', ARCH.shieldbearer, 2], ['trap-1', ARCH.swarmer, 2], ['trap-2', ARCH.swarmer, 2, ROUND_YOU], ['trap-4', ARCH.swarmer, 2, ROUND_YOU],
    ],
    or: [[[3, ARCH.wheeler], [5, ARCH.caster]], [[4, ARCH.boltcart]], [[4, ARCH.firepot], [7, ARCH.drummer]]],
    more: [['trap-2', ARCH.swarmer, 0], ['trap-3', ARCH.grabber, 1, ROUND_YOU], ['trap-1', ARCH.caster, 2]],
  },
  { id: 'town', at: 'town', name: 'the shadow town', crews: [], who: [], more: [] },
  {
    // those who weren't in the camp: they have come down on the village while it got dark, and its people have shut their doors
    id: 'village', at: 'village', name: 'the village', out: 'villager', crews: [{ sees: 10 }, { sees: 13 }],
    runner: { n: 0, to: 'raid-5', wakes: 1 },
    who: [
      ['raid-0', ARCH.swarmer, 0], ['raid-1', ARCH.grabber, 0], ['raid-2', ARCH.caster, 0],
      ['raid-3', ARCH.swarmer, 1, ROUND_YOU], ['raid-4', ARCH.swarmer, 1], ['raid-5', ARCH.shieldbearer, 1], ['raid-6', ARCH.caster, 1],
      ['village-drum', ARCH.wardrum, 1],
    ],
    or: [[[4, ARCH.drummer], [6, ARCH.firepot]], [[5, ARCH.wheeler], [3, ARCH.caster]], [[6, ARCH.boltcart]]],
    more: [['raid-1', ARCH.swarmer, 0], ['raid-7', ARCH.grabber, 1, ROUND_YOU]],
  },
  // ---- goblins
  {
    // a gate of their own across the road: who passes, pays. Their runner goes for those who sleep up the road
    id: 'toll', at: 'toll', name: 'the goblins\' toll gate', crews: [{ sees: 10 }, { sees: 8, comes: ['toll-from-0', 'toll-from-1'] }],
    runner: { n: 0, to: 'toll-from-0', wakes: 1 },
    who: [
      ['toll-post-0', ARCH.swarmer, 0], ['toll-gate-0', ARCH.shieldbearer, 0], ['toll-gate-1', ARCH.grabber, 0], ['toll-post-1', ARCH.caster, 0], ['toll-post-2', ARCH.caster, 0],
      ['toll-gate-0', ARCH.swarmer, 1], ['toll-gate-1', ARCH.swarmer, 1, ROUND_YOU], ['toll-post-1', ARCH.grabber, 1, ROUND_YOU],
      ['toll-drum', ARCH.wardrum, 0],
    ],
    or: [[[3, ARCH.boltcart]], [[1, ARCH.wheeler], [2, ARCH.swarmer]], [[3, ARCH.carrier], [4, ARCH.swarmer]], [[4, ARCH.drummer], [2, ARCH.swarmer]]],
    more: [['toll-post-3', ARCH.caster, 0], ['toll-gate-0', ARCH.swarmer, 1, ROUND_YOU]],
  },
  {
    // a shaman who calls the others out of the wood, a few at a time, for as long as he stands, and mends those who hold you off him
    id: 'callers', at: 'callers', name: 'the shaman who calls', crews: [{ sees: 10 }, { sees: 8, comes: ['callers-from-0', 'callers-from-1'], follows: { crew: 0, secs: 6 }, again: { every: 13, most: 4, by: [0] } }],
    who: [
      ['callers-0', ARCH.shaman, 0, 0, EL.life], ['callers-1', ARCH.shieldbearer, 0], ['callers-2', ARCH.shieldbearer, 0], ['callers-3', ARCH.grabber, 0, ROUND_YOU], ['callers-4', ARCH.swarmer, 0],
      ['callers-1', ARCH.swarmer, 1], ['callers-2', ARCH.swarmer, 1, ROUND_YOU], ['callers-3', ARCH.swarmer, 1],
    ],
    or: [[[4, ARCH.firepot]], [[0, ARCH.shaman, EL.cold], [1, ARCH.wheeler]], [[0, ARCH.shaman, EL.fire]]],
    more: [['callers-2', ARCH.grabber, 0, ROUND_YOU], ['callers-2', ARCH.caster, 1]],
  },
  {
    // archers where the road climbs, behind shields. Once it has begun others come up the road behind you
    id: 'overlook', at: 'overlook', name: 'the archers up the slope', crews: [{ sees: 13 }, { sees: 8, comes: ['overlook-from-0', 'overlook-from-1'], follows: { crew: 0, secs: 11, heard: true } }],
    who: [
      ['overlook-0', ARCH.caster, 0], ['overlook-1', ARCH.caster, 0], ['overlook-3', ARCH.shieldbearer, 0], ['overlook-4', ARCH.shieldbearer, 0], ['overlook-5', ARCH.grabber, 0],
      ['overlook-3', ARCH.swarmer, 1], ['overlook-4', ARCH.swarmer, 1], ['overlook-5', ARCH.grabber, 1],
    ],
    or: [[[0, ARCH.boltcart], [1, ARCH.firepot]], [[2, ARCH.wheeler], [3, ARCH.wheeler]]],
    more: [['overlook-2', ARCH.caster, 0], ['overlook-4', ARCH.swarmer, 1]],
  },
  // ---- the dead
  {
    // goblins who open graves for what was buried with people. It wakes those who lie there
    id: 'diggers', at: 'diggers', name: 'the grave robbers', crews: [{ sees: 8 }, { sees: 8, rises: true, follows: { crew: 0, secs: 5 } }],
    who: [
      ['diggers-0', ARCH.swarmer, 0, WORKS], ['diggers-1', ARCH.swarmer, 0, WORKS | ROUND_YOU], ['diggers-2', ARCH.swarmer, 0, WORKS], ['diggers-3', ARCH.grabber, 0],
      ...rising('diggers', 6, 1),
    ],
    or: [[[3, ARCH.shieldbearer], [1, ARCH.firepot]]],
    more: [['diggers-1', ARCH.swarmer, 0], ['diggers-grave-2', ARCH.skeleton, 1]],
  },
  {
    // a dead knight and his men, still on the round they walked when they lived
    id: 'march', at: 'march', name: 'the dead knight on his round', crews: [{ sees: 9, walks: 'march-walk' }],
    who: [['march', ARCH.deadKnight, 0], ['march', ARCH.skeleton, 0], ['march', ARCH.skeleton, 0], ['march', ARCH.skeleton, 0, ROUND_YOU], ['march', ARCH.skeleton, 0, ROUND_YOU], ['march', ARCH.skeleton, 0], ['march', ARCH.skeleton, 0]],
    more: [['march', ARCH.skeleton, 0], ['march', ARCH.skeleton, 0, ROUND_YOU], ['march', ARCH.skeleton, 0]],
  },
  {
    // two soldiers behind carts and barrels, holding the road against what comes up it: three times, and then their captain
    id: 'barricade', at: 'barricade', name: 'the soldiers\' barricade', with: [['barricade-held-0', ARCH.soldier], ['barricade-held-1', ARCH.soldier]],
    crews: [
      { sees: 12, near: 24 }, { sees: 12, comes: ['barricade-from-0', 'barricade-from-1'], follows: { crew: 0, secs: 9 }, again: { every: 15, most: 2, by: [] } },
      { sees: 12, comes: ['barricade-from-1', 'barricade-from-0'], follows: { crew: 1, secs: 26 } },
    ],
    who: [
      ['barricade-0', ARCH.skeleton, 0], ['barricade-1', ARCH.skeleton, 0], ['barricade-2', ARCH.skeleton, 0], ['barricade-3', ARCH.skeleton, 0],
      ['barricade-0', ARCH.skeleton, 1], ['barricade-1', ARCH.skeleton, 1], ['barricade-2', ARCH.skeleton, 1], ['barricade-3', ARCH.skeleton, 1, ROUND_YOU], ['barricade-0', ARCH.skeleton, 1, ROUND_YOU],
      ['barricade-1', ARCH.deadKnight, 2],
    ],
    more: [['barricade-2', ARCH.skeleton, 0], ['barricade-3', ARCH.skeleton, 1], ['barricade-0', ARCH.skeleton, 1]],
  },
  {
    // in the woods, among old stones: the one who woke them. The dead take his wounds for him: those who lie here, then two knights, then everybody who fell
    id: 'barrow', at: 'barrow', out: 'barrow-tied', name: 'the necromancer at the stones', offRoad: true,
    crews: [{ sees: 11, rounds: true }, { sees: 9, follows: { crew: 0, secs: 4, heard: true } }, { sees: 9, rises: true, follows: { crew: 1, secs: 4 } }, { sees: 12, rises: true }, { sees: 12, rises: true }, { sees: 12, rises: true }],
    warded: { by: 2, open: 6, health: 2.25, away: 40, chase: 14, every: 10, rounds: [
      { crew: 2, to: 0.8, friends: 0, says: 'Next page. Sir Edric. Sir Osmund. Up you get.', moment: 'knights' }, { crew: 3, to: 0.6, friends: 1, steps: 0.67, mends: "You're coming apart, sir. Hold still.", says: 'Everybody, then. From the top.', moment: 'everybody' }, { crew: 4, to: 0, friends: 2, then: { crew: 5, left: 2, friends: 1 }, says: "No. Somebody always goes before me. Always.", moment: 'alone' },
    ] },
    who: [
      ['barrow-guard-0', ARCH.skeleton, 0], ['barrow-guard-1', ARCH.skeleton, 0],
      ['barrow-0', ARCH.necromancer, 1, 0, EL.cold], ['barrow-1', ARCH.skeleton, 1], ['barrow-2', ARCH.skeleton, 1, ROUND_YOU], ['barrow-3', ARCH.skeleton, 1],
      ...rising('barrow', 6, 2),
      ['barrow-1', ARCH.deadKnight, 3], ['barrow-3', ARCH.deadKnight, 3],
      ...rising('barrow', 6, 4), ['barrow-1', ARCH.skeleton, 4], ['barrow-3', ARCH.skeleton, 4, ROUND_YOU],
      // (one of the knights again, and those who lie deepest)
      ['barrow-3', ARCH.deadKnight, 5], ...rising('barrow', 5, 5),
    ],
    or: [[[2, ARCH.necromancer, EL.fire]]],
    more: [['barrow-1', ARCH.skeleton, 1], ['barrow-grave-3', ARCH.skeleton, 2]],
  },
  {
    // the end of that road: the dead have come to the village, and somebody stands in its square who tells them to
    id: 'besieged', at: 'besieged', name: 'the village and the dead', out: 'villager',
    crews: [{ sees: 10 }, { sees: 12, follows: { crew: 0, secs: 14 } }, { sees: 9, comes: ['raid-from-0', 'raid-from-1', 'raid-from-2'], follows: { crew: 1, secs: 5 }, again: { every: 10, most: 5, by: [4], binds: { grows: 1, crowd: 18 } } }],
    who: [
      ['raid-0', ARCH.skeleton, 0], ['raid-1', ARCH.skeleton, 0], ['raid-2', ARCH.skeleton, 0, ROUND_YOU], ['raid-0', ARCH.skeleton, 0],
      ['raid-6', ARCH.necromancer, 1, 0, EL.cold], ['raid-4', ARCH.deadKnight, 1], ['raid-3', ARCH.skeleton, 1], ['raid-5', ARCH.skeleton, 1, ROUND_YOU],
      ['raid-0', ARCH.skeleton, 2], ['raid-1', ARCH.skeleton, 2], ['raid-2', ARCH.skeleton, 2], ['raid-3', ARCH.skeleton, 2],
    ],
    or: [[[4, ARCH.necromancer, EL.fire]]],
    more: [['raid-1', ARCH.skeleton, 0], ['raid-7', ARCH.skeleton, 1, ROUND_YOU], ['raid-2', ARCH.skeleton, 2]],
  },
  // ---- the sun cult
  {
    // they stop whoever comes up the road, and send one of them for a priest
    id: 'pickets', at: 'pickets', name: 'the cult\'s pickets', crews: [{ sees: 9 }, { sees: 8, comes: ['pickets-from-0', 'pickets-from-1'] }],
    runner: { n: 0, to: 'pickets-from-0', wakes: 1 },
    who: [
      ['pickets-3', ARCH.cultist, 0], ['pickets-0', ARCH.cultBruiser, 0], ['pickets-1', ARCH.cultist, 0], ['pickets-2', ARCH.cultist, 0, ROUND_YOU],
      ['pickets-0', ARCH.cultPriest, 1, 0, EL.fire], ['pickets-1', ARCH.cultist, 1], ['pickets-2', ARCH.cultist, 1, ROUND_YOU], ['pickets-3', ARCH.cultist, 1],
    ],
    or: [[[4, ARCH.cultPriest, EL.shield], [5, ARCH.cultBruiser]], [[4, ARCH.cultPriest, EL.life]]],
    more: [['pickets-1', ARCH.cultist, 0], ['pickets-2', ARCH.cultist, 1]],
  },
  {
    // stone for what they build, on its way up the slope: they are above you
    id: 'haulers', at: 'haulers', name: 'the cult hauling stone uphill', crews: [{ sees: 12 }, { sees: 12, follows: { crew: 0, secs: 6 } }],
    who: [
      ['haulers-0', ARCH.cultBruiser, 0], ['haulers-1', ARCH.cultBruiser, 0], ['haulers-2', ARCH.cultPriest, 0, 0, EL.fire], ['haulers-3', ARCH.cultist, 0, ROUND_YOU],
      ['haulers-4', ARCH.cultist, 1], ['haulers-5', ARCH.cultist, 1, ROUND_YOU], ['haulers-3', ARCH.cultPriest, 1, 0, EL.shield],
    ],
    or: [[[2, ARCH.cultPriest, EL.life], [6, ARCH.cultPriest, EL.fire]]],
    more: [['haulers-4', ARCH.cultist, 0], ['haulers-5', ARCH.cultist, 1]],
  },
  {
    // people taken on the road, waiting under guard to be put to work
    id: 'captives', at: 'captives', name: 'the cult\'s captives', out: 'captives-free', crews: [{ sees: 10, rounds: true }, { sees: 8, follows: { crew: 0, secs: 3, heard: true } }],
    who: [
      ['captives-guard-0', ARCH.cultist, 0], ['captives-guard-1', ARCH.cultist, 0],
      ['captives-0', ARCH.cultBruiser, 1], ['captives-1', ARCH.cultist, 1, ROUND_YOU], ['captives-2', ARCH.cultist, 1], ['captives-3', ARCH.cultPriest, 1, 0, EL.fire],
    ],
    or: [[[5, ARCH.cultPriest, EL.shield], [4, ARCH.cultBruiser]]],
    more: [['captives-2', ARCH.cultist, 1], ['captives-1', ARCH.cultist, 1, ROUND_YOU]],
  },
  {
    // in the woods: they are digging a power source out of the ground. While a priest stands, more come from the tents
    id: 'dig', at: 'dig', name: 'the cult digging', offRoad: true,
    crews: [{ sees: 11, rounds: true }, { sees: 9, follows: { crew: 0, secs: 3, heard: true } }, { sees: 8, comes: ['dig-from-0', 'dig-from-1'], follows: { crew: 1, secs: 7 }, again: { every: 13, most: 4, by: [2, 3] } }],
    who: [
      ['dig-guard-0', ARCH.cultist, 0], ['dig-guard-1', ARCH.cultist, 0],
      ['dig-0', ARCH.cultPriest, 1, 0, EL.fire], ['dig-1', ARCH.cultPriest, 1, 0, EL.life],
      ['dig-work-0', ARCH.cultist, 1, WORKS], ['dig-work-1', ARCH.cultist, 1, WORKS | ROUND_YOU], ['dig-work-2', ARCH.cultist, 1, WORKS], ['dig-2', ARCH.cultBruiser, 1],
      ['dig-0', ARCH.cultist, 2], ['dig-1', ARCH.cultist, 2, ROUND_YOU], ['dig-2', ARCH.cultist, 2],
    ],
    or: [[[3, ARCH.cultPriest, EL.shield]]],
    more: [['dig-work-1', ARCH.cultist, 1, WORKS], ['dig-2', ARCH.cultist, 2]],
  },
  {
    // the end of that road: the cult has the village, and its people are shut in
    id: 'taken', at: 'taken', name: 'the village and the cult', out: 'villager', crews: [{ sees: 10 }, { sees: 12 }],
    runner: { n: 1, to: 'raid-5', wakes: 1 },
    who: [
      ['raid-0', ARCH.cultBruiser, 0], ['raid-1', ARCH.cultist, 0], ['raid-2', ARCH.cultist, 0, ROUND_YOU],
      ['raid-6', ARCH.cultPriest, 1, 0, EL.fire], ['raid-3', ARCH.cultPriest, 1, 0, EL.life], ['raid-4', ARCH.cultBruiser, 1], ['raid-5', ARCH.cultist, 1, ROUND_YOU], ['raid-7', ARCH.cultist, 1], ['raid-8', ARCH.cultist, 1],
    ],
    or: [[[4, ARCH.cultPriest, EL.shield]]],
    more: [['raid-2', ARCH.cultist, 0], ['raid-7', ARCH.cultist, 1, ROUND_YOU]],
  },
  // ---- more of the goblins, the dead and the cult (at the end: a world goes by their order)
  {
    // the biggest at a stone (two of them, for a party), and the others who have laid bets
    id: 'brawl', at: 'brawl', name: 'the goblins\' contest', crews: [{ sees: 9 }, { sees: 9, follows: { crew: 0, secs: 2 } }],
    who: [
      ['brawl-2', ARCH.swarmer, 0], ['brawl-5', ARCH.grabber, 0, ROUND_YOU],
      ['brawl-0', ARCH.brute, 1, WORKS], ['brawl-1', ARCH.swarmer, 1, WORKS],
    ],
    or: [[[0, ARCH.firepot]], [[3, ARCH.firepot], [0, ARCH.caster]]],
    more: [['brawl-1', ARCH.brute, 1, WORKS], ['brawl-4', ARCH.caster, 0], ['brawl-3', ARCH.swarmer, 0, ROUND_YOU]],
  },
  {
    // goblins on their way out with all they own, held up by a cart. What they run from comes down the road after them
    id: 'runaways', at: 'runaways', name: 'the goblins who are leaving',
    crews: [{ sees: 9 }, { sees: 12, comes: ['runaways-from-0', 'runaways-from-1'], follows: { crew: 0, secs: 9 }, again: { every: 12, most: 2, by: [] } }],
    who: [
      ['runaways-0', ARCH.swarmer, 0, WORKS], ['runaways-1', ARCH.swarmer, 0, WORKS], ['runaways-2', ARCH.grabber, 0, WORKS | ROUND_YOU], ['runaways-3', ARCH.shieldbearer, 0], ['runaways-4', ARCH.caster, 0],
      ['runaways-0', ARCH.skeleton, 1], ['runaways-1', ARCH.skeleton, 1], ['runaways-5', ARCH.skeleton, 1, ROUND_YOU], ['runaways-6', ARCH.skeleton, 1],
    ],
    or: [[[3, ARCH.wheeler]], [[4, ARCH.firepot], [1, ARCH.drummer]], [[2, ARCH.carrier]]],
    more: [['runaways-5', ARCH.swarmer, 0], ['runaways-6', ARCH.skeleton, 1, ROUND_YOU]],
  },
  {
    // the ones who stayed, in a ring of carts and stakes across the road. The dead they expect come up all round it, and you are in it too
    id: 'laststand', at: 'laststand', name: 'the goblins\' last stand',
    crews: [{ sees: 11 }, { sees: 12, rises: true, follows: { crew: 0, secs: 8 }, again: { every: 12, most: 3, by: [] } }],
    who: [
      ['laststand-0', ARCH.shaman, 0, 0, EL.life], ['laststand-1', ARCH.shieldbearer, 0], ['laststand-2', ARCH.shieldbearer, 0], ['laststand-3', ARCH.grabber, 0, ROUND_YOU], ['laststand-4', ARCH.caster, 0], ['laststand-5', ARCH.swarmer, 0],
      ...rising('laststand', 5, 1),
    ],
    or: [[[4, ARCH.boltcart]], [[1, ARCH.wheeler], [5, ARCH.drummer]], [[4, ARCH.beekeeper]]],
    more: [['laststand-6', ARCH.swarmer, 0], ['laststand-grave-5', ARCH.skeleton, 1]],
  },
  {
    // the dead at the door of a hut, with people in it
    id: 'hut', at: 'hut', name: 'the hut and the dead', out: 'hut-folk',
    crews: [{ sees: 9 }, { sees: 10, rises: true, follows: { crew: 0, secs: 6 }, again: { every: 11, most: 2, by: [] } }],
    who: [
      ['hut-0', ARCH.skeleton, 0, WORKS], ['hut-1', ARCH.skeleton, 0, WORKS], ['hut-2', ARCH.skeleton, 0, ROUND_YOU], ['hut-3', ARCH.skeleton, 0], ['hut-4', ARCH.skeleton, 0],
      ...rising('hut', 4, 1),
    ],
    more: [['hut-3', ARCH.skeleton, 0], ['hut-grave-4', ARCH.skeleton, 1]],
  },
  {
    // the cult on its way to pray, its priests in the middle. Those who walk last catch up once it has begun
    id: 'procession', at: 'procession', name: 'the cult\'s procession', crews: [{ sees: 9, walks: 'procession-walk' }, { sees: 9, comes: ['procession-from-0', 'procession-from-1'], follows: { crew: 0, secs: 8 } }],
    who: [
      ['procession', ARCH.cultPriest, 0, 0, EL.fire], ['procession', ARCH.cultist, 0], ['procession', ARCH.cultist, 0, ROUND_YOU], ['procession', ARCH.cultBruiser, 0], ['procession', ARCH.cultPriest, 0, 0, EL.life], ['procession', ARCH.cultist, 0],
      ['procession', ARCH.cultBruiser, 1], ['procession', ARCH.cultist, 1], ['procession', ARCH.cultist, 1, ROUND_YOU],
    ],
    or: [[[4, ARCH.cultPriest, EL.shield]], [[0, ARCH.cultPriest, EL.life], [4, ARCH.cultPriest, EL.fire]]],
    more: [['procession', ARCH.cultist, 0], ['procession', ARCH.cultist, 1]],
  },
  // ---- a war, an oath, a burning, and goblins who have settled
  {
    // goblins at a row of straw soldiers, and the big one who shouts at them
    id: 'drill', at: 'drill', name: 'the goblins\' drill', crews: [{ sees: 9 }, { sees: 9, follows: { crew: 0, secs: 4 } }],
    who: [
      ['drill-0', ARCH.swarmer, 0, WORKS], ['drill-1', ARCH.swarmer, 0, WORKS | ROUND_YOU], ['drill-2', ARCH.swarmer, 0, WORKS], ['drill-3', ARCH.grabber, 0, WORKS | ROUND_YOU], ['drill-4', ARCH.shieldbearer, 0],
      ['drill-5', ARCH.brute, 1], ['drill-6', ARCH.caster, 1],
    ],
    or: [[[5, ARCH.carrier], [6, ARCH.swarmer]], [[4, ARCH.drummer], [6, ARCH.firepot]], [[5, ARCH.boltcart], [4, ARCH.wheeler]]],
    more: [['drill-6', ARCH.caster, 1], ['drill-0', ARCH.swarmer, 0, WORKS], ['drill-5', ARCH.shieldbearer, 1]],
  },
  {
    // they fill the pots that others throw, and throw them too
    id: 'potmakers', at: 'potmakers', name: 'the goblins who fill the pots', crews: [{ sees: 10 }, { sees: 9, follows: { crew: 0, secs: 6 } }],
    who: [
      ['potmakers-0', ARCH.firepot, 0, WORKS], ['potmakers-1', ARCH.grabber, 0, WORKS | ROUND_YOU], ['potmakers-2', ARCH.firepot, 0, WORKS], ['potmakers-3', ARCH.shieldbearer, 0],
      ['potmakers-4', ARCH.swarmer, 1], ['potmakers-5', ARCH.swarmer, 1, ROUND_YOU], ['potmakers-6', ARCH.firepot, 1],
    ],
    or: [[[3, ARCH.grabber], [6, ARCH.caster]], [[4, ARCH.shaman, EL.fire]], [[3, ARCH.wheeler], [5, ARCH.drummer]]],
    more: [['potmakers-6', ARCH.firepot, 1], ['potmakers-4', ARCH.swarmer, 1, ROUND_YOU]],
  },
  {
    // whoever minds the hives, and the others who have come for the honey
    id: 'apiary', at: 'apiary', name: 'the goblins\' hives', crews: [{ sees: 10 }, { sees: 9, follows: { crew: 0, secs: 8 } }],
    who: [
      ['apiary-0', ARCH.beekeeper, 0], ['apiary-1', ARCH.swarmer, 0, WORKS], ['apiary-2', ARCH.grabber, 0, WORKS | ROUND_YOU], ['apiary-3', ARCH.shieldbearer, 0],
      ['apiary-4', ARCH.caster, 1], ['apiary-5', ARCH.swarmer, 1],
    ],
    or: [[[4, ARCH.beekeeper], [3, ARCH.swarmer]], [[3, ARCH.wheeler], [5, ARCH.grabber]], [[4, ARCH.shaman, EL.life]]],
    more: [['apiary-4', ARCH.beekeeper, 1], ['apiary-5', ARCH.swarmer, 1, ROUND_YOU]],
  },
  {
    // two lookouts with the road between them. Once you are in it, others close it behind you
    id: 'crossfire', at: 'crossfire', name: 'the archers on both sides', crews: [{ sees: 11 }, { sees: 8, comes: ['crossfire-from-0', 'crossfire-from-1'], follows: { crew: 0, secs: 9, heard: true } }],
    who: [
      ['crossfire-0', ARCH.caster, 0], ['crossfire-2', ARCH.caster, 0], ['crossfire-1', ARCH.caster, 0], ['crossfire-4', ARCH.shieldbearer, 0], ['crossfire-5', ARCH.shieldbearer, 0],
      ['crossfire-4', ARCH.swarmer, 1], ['crossfire-5', ARCH.swarmer, 1, ROUND_YOU], ['crossfire-6', ARCH.grabber, 1],
    ],
    or: [[[0, ARCH.firepot], [1, ARCH.firepot]], [[3, ARCH.boltcart], [2, ARCH.swarmer]], [[3, ARCH.wheeler], [4, ARCH.wheeler], [7, ARCH.swarmer]]],
    more: [['crossfire-3', ARCH.caster, 0], ['crossfire-6', ARCH.swarmer, 1]],
  },
  {
    // two soldiers who walked beside a wagon, and goblins who want it: from the front, and then from behind as well
    id: 'patrol', at: 'patrol', name: 'the soldiers with the wagon', with: [['patrol-held-0', ARCH.soldier], ['patrol-held-1', ARCH.soldier]],
    crews: [
      { sees: 12, near: 20 }, { sees: 12, comes: ['patrol-from-0', 'patrol-from-1'], follows: { crew: 0, secs: 9 } },
      { sees: 12, comes: ['patrol-behind-0', 'patrol-behind-1'], follows: { crew: 1, secs: 12 } },
    ],
    who: [
      ['patrol-0', ARCH.swarmer, 0], ['patrol-1', ARCH.grabber, 0, ROUND_YOU], ['patrol-2', ARCH.shieldbearer, 0], ['patrol-3', ARCH.caster, 0],
      ['patrol-0', ARCH.swarmer, 1], ['patrol-1', ARCH.swarmer, 1], ['patrol-2', ARCH.caster, 1], ['patrol-3', ARCH.grabber, 1, ROUND_YOU],
      ['patrol-0', ARCH.brute, 2], ['patrol-1', ARCH.swarmer, 2],
    ],
    or: [[[8, ARCH.carrier], [3, ARCH.swarmer]], [[3, ARCH.firepot], [2, ARCH.wheeler]], [[6, ARCH.shaman, EL.cold], [8, ARCH.shieldbearer]]],
    more: [['patrol-2', ARCH.swarmer, 0], ['patrol-3', ARCH.swarmer, 1], ['patrol-2', ARCH.caster, 2]],
  },
  {
    // one dead knight at one grave. While he stands, those buried round it stand up with him
    id: 'vigil', at: 'vigil', name: 'somebody at a lone grave', crews: [{ sees: 8 }, { sees: 9, rises: true, follows: { crew: 0, secs: 5 }, again: { every: 11, most: 3, by: [0] } }],
    who: [['vigil-0', ARCH.deadKnight, 0], ...rising('vigil', 5, 1)],
    or: [[[0, ARCH.necromancer, EL.cold]], [[0, ARCH.necromancer, EL.fire], [1, ARCH.deadKnight]]],
    more: [['vigil-grave-5', ARCH.skeleton, 1], ['vigil-1', ARCH.skeleton, 0, ROUND_YOU]],
  },
  {
    // the gate of the old road and those who kept it: one knight at first, and the other once he hears it
    id: 'doorkeepers', at: 'doorkeepers', name: 'the keepers of the old gate', crews: [{ sees: 9 }, { sees: 9, follows: { crew: 0, secs: 11 } }, { sees: 9, rises: true, follows: { crew: 0, secs: 7 } }],
    who: [
      ['doorkeepers-0', ARCH.deadKnight, 0], ['doorkeepers-2', ARCH.skeleton, 0], ['doorkeepers-3', ARCH.skeleton, 0, ROUND_YOU],
      ['doorkeepers-1', ARCH.deadKnight, 1], ...rising('doorkeepers', 4, 2),
    ],
    or: [[[3, ARCH.necromancer, EL.cold]]],
    more: [['doorkeepers-4', ARCH.skeleton, 0], ['doorkeepers-grave-4', ARCH.skeleton, 2], ['doorkeepers-grave-5', ARCH.skeleton, 2, ROUND_YOU]],
  },
  {
    // the cult at its song, each priest with something else in hand
    id: 'circle', at: 'circle', name: 'the cult\'s circle', crews: [{ sees: 9 }, { sees: 9, follows: { crew: 0, secs: 4 } }],
    who: [
      ['circle-3', ARCH.cultist, 0], ['circle-4', ARCH.cultist, 0, ROUND_YOU], ['circle-5', ARCH.cultist, 0],
      ['circle-0', ARCH.cultPriest, 1, 0, EL.fire], ['circle-1', ARCH.cultPriest, 1, 0, EL.shield], ['circle-6', ARCH.cultBruiser, 1],
    ],
    or: [[[4, ARCH.cultPriest, EL.life]], [[3, ARCH.cultPriest, EL.shield], [4, ARCH.cultPriest, EL.life], [0, ARCH.cultBruiser]]],
    more: [['circle-2', ARCH.cultPriest, 1, 0, EL.life], ['circle-3', ARCH.cultist, 0], ['circle-4', ARCH.cultist, 1]],
  },
  {
    // the cult burning the dead who walked here. Some of those weren't finished yet
    id: 'pyre', at: 'pyre', name: 'the cult burning the dead', crews: [{ sees: 9 }, { sees: 9, rises: true, follows: { crew: 0, secs: 8 } }],
    who: [
      ['pyre-0', ARCH.cultist, 0, WORKS], ['pyre-1', ARCH.cultist, 0, WORKS | ROUND_YOU], ['pyre-2', ARCH.cultPriest, 0, 0, EL.fire], ['pyre-3', ARCH.cultist, 0], ['pyre-4', ARCH.cultBruiser, 0],
      ...rising('pyre', 4, 1),
    ],
    or: [[[2, ARCH.cultPriest, EL.shield], [3, ARCH.cultPriest, EL.fire]], [[4, ARCH.cultist], [3, ARCH.cultPriest, EL.life]]],
    more: [['pyre-3', ARCH.cultist, 0, ROUND_YOU], ['pyre-grave-4', ARCH.skeleton, 1]],
  },
  // ---- fights there is no walking away from
  {
    // a villager tied up on a sledge: one goblin drags it off as soon as they see you (carried.ts), and the others stay to hold you up
    id: 'carried', at: 'carried', name: 'the villager carried off', crews: [{ sees: 13 }, { sees: 13, follows: { crew: 0, secs: 0.5 } }],
    who: [
      ['carried-0', ARCH.swarmer, 0], ['carried-1', ARCH.swarmer, 0, BESIDE],
      ['carried-2', ARCH.shieldbearer, 1], ['carried-3', ARCH.shieldbearer, 1], ['carried-4', ARCH.caster, 1], ['carried-5', ARCH.grabber, 1, ROUND_YOU], ['carried-6', ARCH.swarmer, 1],
    ],
    or: [[[4, ARCH.firepot]], [[2, ARCH.wheeler], [6, ARCH.caster]]],
    more: [['carried-6', ARCH.swarmer, 1], ['carried-4', ARCH.caster, 1]],
  },
  {
    // a wide ring of old stones across the road, and graves in it. Thorns close it behind whoever walks to its middle (thorns.ts), and the dead come up all round
    id: 'stones', at: 'stones', name: 'the ring of stones that closes',
    crews: [{ sees: 4, rises: true, near: 7 }, { sees: 6, rises: true, follows: { crew: 0, secs: 7 } }, { sees: 6, rises: true, follows: { crew: 1, secs: 9 }, again: { every: 9, most: 2, by: [] } }],
    who: [
      ...rising('stones', 5, 0),
      ['stones-knight-0', ARCH.deadKnight, 1], ...[5, 6, 7].map((n): Place => [`stones-grave-${n}`, ARCH.skeleton, 1, n % 2 ? ROUND_YOU : 0]),
      ...[8, 9, 10, 11].map((n): Place => [`stones-grave-${n}`, ARCH.skeleton, 2, n % 2 ? ROUND_YOU : 0]),
    ],
    or: [[[5, ARCH.necromancer, EL.cold]], [[11, ARCH.deadKnight]]],
    more: [['stones-knight-1', ARCH.deadKnight, 2], ['stones-grave-0', ARCH.skeleton, 2]],
  },
  {
    // an old gate beside the road that opens for whoever stays by its stone (hold.ts). Nobody is there until somebody goes up to it; then they come, from another side each time
    id: 'hold', at: 'hold', name: 'the gate that opens slowly',
    crews: [{ sees: 5, near: 4.5, comes: HOLD_FROM }, { sees: 5, comes: HOLD_FROM, follows: { crew: 0, secs: 9 }, again: { every: 9, most: 99, by: [] } }],
    who: [
      ['hold', ARCH.swarmer, 0], ['hold', ARCH.swarmer, 0], ['hold', ARCH.shieldbearer, 0],
      ['hold', ARCH.swarmer, 1, ROUND_YOU], ['hold', ARCH.shieldbearer, 1], ['hold', ARCH.caster, 1], ['hold', ARCH.grabber, 1],
    ],
    or: [[[5, ARCH.firepot]], [[4, ARCH.wheeler], [6, ARCH.caster]]],
    more: [['hold', ARCH.swarmer, 1], ['hold', ARCH.swarmer, 1, ROUND_YOU], ['hold', ARCH.caster, 1]],
  },
  {
    // a bridge with nobody on it. Once somebody is halfway over they come from both ends, shields first, and there is no way round a shield there
    id: 'bridge', at: 'bridge', name: 'the bridge with goblins at both ends',
    crews: [
      { sees: 5, near: 4, comes: ['bridge-from-0'] }, { sees: 5, near: 4, comes: ['bridge-from-1'] },
      { sees: 5, comes: ['bridge-from-1'], follows: { crew: 0, secs: 14 } }, { sees: 5, comes: ['bridge-from-0'], follows: { crew: 2, secs: 12 } },
    ],
    who: [
      ['bridge', ARCH.shieldbearer, 0], ['bridge', ARCH.swarmer, 0], ['bridge', ARCH.swarmer, 0], ['bridge', ARCH.caster, 0],
      ['bridge', ARCH.shieldbearer, 1], ['bridge', ARCH.swarmer, 1], ['bridge', ARCH.swarmer, 1], ['bridge', ARCH.caster, 1],
      ['bridge', ARCH.brute, 2], ['bridge', ARCH.swarmer, 2],
      ['bridge', ARCH.grabber, 3], ['bridge', ARCH.swarmer, 3],
    ],
    or: [[[3, ARCH.firepot], [8, ARCH.wheeler]], [[7, ARCH.grabber], [10, ARCH.caster]]],
    more: [['bridge', ARCH.shieldbearer, 0], ['bridge', ARCH.shieldbearer, 1]],
  },
  // ---- villages that nobody troubles: whoever lives there knows where the trouble is (bystanders.ts). Beaten from the start (trip.ts)
  { id: 'calm', at: 'calm', name: 'the quiet village', out: 'calm-villager', crews: [], who: [], more: [] },
  { id: 'calm2', at: 'calm2', name: 'the far village', out: 'calm2-villager', crews: [], who: [], more: [] },
  // ---- people of a land's story (land-tales.ts), where the generator put them: Hanna by her cart, and she and her brother afterwards
  { id: 'calm-cart', at: 'hanna', name: 'the cart by the road', out: 'hanna', crews: [], who: [], more: [] },
  { id: 'calm-home', at: 'hanna-home', name: 'Hanna and Jory', out: 'hanna-home', crews: [], who: [], more: [] },
  // (the gang's: Morten at his gate and Sissel leaving, whichever goblin kept the gate, and the two of them in the village afterwards)
  { id: 'calm-gate', at: 'morten', name: 'Morten\'s gate', out: 'morten', crews: [], who: [], more: [] },
  { id: 'calm-leaving', at: 'sissel', name: 'the woman with the handcart', out: 'sissel', crews: [], who: [], more: [] },
  { id: 'calm-gate-left', at: 'morten', name: 'the gate', out: 'morten', crews: [], who: [], more: [] },
  { id: 'calm-back', at: 'sissel-home', name: 'Sissel and Morten', out: 'sissel-home', crews: [], who: [], more: [] },
  // (and the barn that Morten told them of: barn.ts)
  { id: 'calm-barn', at: 'silver', name: 'the barn with no silver in it', out: 'silver', crews: [], who: [], more: [] },
  // (the lamps': Signe on the road, those in the town by day, the innkeeper at his door, and the town once it is over; and where it ends, whose fight is stag.ts's)
  { id: 'calm-signe', at: 'signe', name: 'the lamplighter\'s apprentice', out: 'signe', crews: [], who: [], more: [] },
  { id: 'calm-town', at: 'halvard', name: 'the town', out: 'townsman', crews: [], who: [], more: [] },
  { id: 'calm-inn', at: 'inn', name: 'the inn', out: 'inn', crews: [], who: [], more: [] },
  { id: 'calm-lit', at: 'signe-home', name: 'the town', out: 'townsman', crews: [], who: [], more: [] },
  { id: 'oldstones', at: 'stag', name: 'the old stones', offRoad: true, crews: [], who: [], more: [] },
  // (and Bo with his cart, where he is stuck and where he gets to: carter.ts)
  { id: 'calm-bo', at: 'bo', name: 'the carter', out: 'bo', crews: [], who: [], more: [] },
  { id: 'calm-bo-there', at: 'bo-there', name: 'the carter', out: 'bo-there', crews: [], who: [], more: [] },
  // (and Egil up his tree, before it is over and still after: hunter-tree.ts)
  { id: 'calm-egil', at: 'egil', name: 'the man in the tree', out: 'egil', crews: [], who: [], more: [] },
  { id: 'calm-egil-still', at: 'egil', name: 'the man in the tree', out: 'egil', crews: [], who: [], more: [] },
  // ---- the long furrow's (furrow-tale.ts)
  ...furrowStops(ROUND_YOU, WORKS),
  // (the people of the war, and the slope before the fort, whose fight is war.ts's)
  { id: 'calm-tormod', at: 'tormod', name: 'the post carrier', out: 'tormod', crews: [], who: [], more: [] },
  { id: 'calm-borghild', at: 'borghild', name: 'the captain\'s aunt', out: 'borghild', crews: [], who: [], more: [] },
  { id: 'calm-eskil', at: 'eskil', name: 'the captain', out: 'eskil', crews: [], who: [], more: [] },
  { id: 'calm-tormod-there', at: 'tormod-there', name: 'the post carrier', out: 'tormod-there', crews: [], who: [], more: [] },
  { id: 'fort', at: 'sledge-top', name: 'the fort', offRoad: true, crews: [], who: [], more: [] },
  {
    // a field of straw soldiers with snow on their heads, and goblins who stand still among them. Those have none on theirs
    id: 'straw', at: 'straw', name: 'the straw army',
    crews: [{ sees: 4.5, hides: true }, { sees: 4.5, hides: true, follows: { crew: 0, secs: 11 } }, { sees: 4.5, hides: true, follows: { crew: 1, secs: 11 } }, { sees: 4.5, hides: true, follows: { crew: 2, secs: 9 } }],
    who: [
      ['straw-0', ARCH.swarmer, 0], ['straw-1', ARCH.swarmer, 0], ['straw-2', ARCH.caster, 0], ['straw-3', ARCH.swarmer, 1], ['straw-4', ARCH.shieldbearer, 1], ['straw-5', ARCH.grabber, 1, ROUND_YOU],
      ['straw-6', ARCH.swarmer, 2], ['straw-7', ARCH.caster, 2], ['straw-8', ARCH.swarmer, 2, ROUND_YOU], ['straw-9', ARCH.brute, 3], ['straw-10', ARCH.swarmer, 3],
    ],
    more: [['straw-1', ARCH.swarmer, 0], ['straw-5', ARCH.shieldbearer, 1], ['straw-8', ARCH.grabber, 2]],
  },
  {
    // goblins who fetch the water for the wagon's ice, out of holes in it: they soak you (buckets.ts, war.ts), and then the shaman's Cold freezes you
    id: 'waterhole', at: 'waterhole', name: 'the water hole', crews: [{ sees: 10 }, { sees: 9, follows: { crew: 0, secs: 6 } }],
    who: [
      ['waterhole-0', ARCH.bucketer, 0], ['waterhole-1', ARCH.bucketer, 0], ['waterhole-2', ARCH.bucketer, 0], ['waterhole-3', ARCH.shaman, 0, 0, EL.cold], ['waterhole-4', ARCH.swarmer, 1], ['waterhole-5', ARCH.shieldbearer, 1], ['waterhole-6', ARCH.swarmer, 1, ROUND_YOU],
    ],
    more: [['waterhole-0', ARCH.bucketer, 0], ['waterhole-4', ARCH.caster, 1], ['waterhole-1', ARCH.bucketer, 0]],
  },
  // (the people of the evening class, and the mine, whose fight is class-land.ts's)
  { id: 'calm-solfrid', at: 'solfrid', name: 'the tinker', out: 'solfrid', crews: [], who: [], more: [] },
  { id: 'calm-poles', at: 'poles', name: 'the houses on poles', out: 'poles', crews: [], who: [], more: [] },
  { id: 'calm-gaute', at: 'gaute-0', name: 'the foreman', out: 'gaute', crews: [], who: [], more: [] },
  { id: 'calm-vidar', at: 'vidar-home-0', name: 'the wizard\'s hut', out: 'vidar-home', crews: [], who: [], more: [] },
  { id: 'mine', at: 'crystal-0', name: 'the mine', offRoad: true, crews: [], who: [], more: [] },
  {
    // pupils with rods of Water along the dam of a dry millpond, and grabbers in its bed, where they wash you to. A rod holds three spells (lessons.ts)
    id: 'waterclass', at: 'waterclass', name: 'the Water class', out: 'miller', crews: [{ sees: 11 }, { sees: 9, follows: { crew: 0, secs: 5 } }],
    who: [
      ['waterclass-0', ARCH.pupil, 0], ['waterclass-1', ARCH.pupil, 0], ['waterclass-2', ARCH.pupil, 0], ['waterclass-3', ARCH.pupil, 0],
      ['waterclass-4', ARCH.grabber, 0], ['waterclass-5', ARCH.grabber, 1], ['waterclass-6', ARCH.brute, 1],
    ],
    more: [['waterclass-1', ARCH.pupil, 0], ['waterclass-4', ARCH.grabber, 1], ['waterclass-6', ARCH.swarmer, 1]],
  },
  {
    // the same with Cold, before a cheese cellar: it slows you, and shields close in
    id: 'coldclass', at: 'coldclass', name: 'the Cold class', out: 'dairy', crews: [{ sees: 11 }, { sees: 9, follows: { crew: 0, secs: 4 } }],
    who: [
      ['coldclass-0', ARCH.pupil, 0], ['coldclass-1', ARCH.pupil, 0], ['coldclass-2', ARCH.pupil, 0],
      ['coldclass-4', ARCH.shieldbearer, 0], ['coldclass-5', ARCH.shieldbearer, 1], ['coldclass-6', ARCH.shieldbearer, 0], ['coldclass-3', ARCH.swarmer, 1, ROUND_YOU],
    ],
    more: [['coldclass-3', ARCH.pupil, 0], ['coldclass-5', ARCH.shieldbearer, 1], ['coldclass-3', ARCH.swarmer, 1, ROUND_YOU]],
  },
  {
    // archers up on a cliff, and brutes on the road below with pupils behind them. The archers shoot at them as well as at you. Then a bell rings, and chalk comes down
    id: 'cliff', at: 'cliff', name: 'the road under the cliff', crews: [{ sees: 13 }, { sees: 9, comes: ['behind-cliff', 'before-cliff'], follows: { crew: 0, secs: 11 } }],
    who: [
      ['cliff-0', ARCH.caster, 0], ['cliff-1', ARCH.caster, 0], ['cliff-3', ARCH.caster, 0], ['cliff-4', ARCH.brute, 0], ['cliff-5', ARCH.pupil, 0], ['cliff-6', ARCH.pupil, 0],
      ['cliff-4', ARCH.brute, 1], ['cliff-5', ARCH.pupil, 1],
    ],
    more: [['cliff-5', ARCH.pupil, 0], ['cliff-6', ARCH.pupil, 1], ['cliff-6', ARCH.swarmer, 1]],
  },
  // ---- the lake (land-tales.ts `lake`)
  { id: 'lake', at: 'arm-well', name: 'the Landlord in the lake', offRoad: true, crews: [], who: [], more: [] }, // (the fight is his own: lakeside.ts)
  {
    // the goblins at the shore's end of the dry road. While their drummer stands, more come up it out of the lake: the arm beside them swings that road away
    id: 'lakeyard', at: 'lakeyard', name: "the goblins' yard on the shore", offRoad: true,
    crews: [{ sees: 12 }, { sees: 8, comes: ['lakeyard-from-0', 'lakeyard-from-1'], follows: { crew: 0, secs: 7 }, again: { every: 13, most: 3, by: [3] } }],
    who: [
      ['lakeyard-0', ARCH.shieldbearer, 0], ['lakeyard-1', ARCH.shieldbearer, 0], ['lakeyard-2', ARCH.firepot, 0], ['lakeyard-3', ARCH.drummer, 0], ['lakeyard-4', ARCH.boltcart, 0], ['lakeyard-5', ARCH.swarmer, 0],
      ['lakeyard-0', ARCH.swarmer, 1], ['lakeyard-1', ARCH.swarmer, 1], ['lakeyard-5', ARCH.grabber, 1],
    ],
    more: [['lakeyard-6', ARCH.swarmer, 0], ['lakeyard-7', ARCH.firepot, 0]],
  },
  {
    // the narrow stretch by the west shore, with a pike in the water beside it as long as a cart, and the archers who came to shoot it (pike.ts)
    id: 'lakepike', at: 'lakepike', name: 'the pike by the road', offRoad: true,
    crews: [{ sees: 14 }],
    who: [['lakepike-0', ARCH.pike, 0], ['lakepike-1', ARCH.caster, 0], ['lakepike-2', ARCH.caster, 0], ['lakepike-3', ARCH.swarmer, 0], ['lakepike-4', ARCH.swarmer, 0]],
    more: [['lakepike-5', ARCH.caster, 0], ['lakepike-6', ARCH.swarmer, 0]],
  },
  {
    // four goblins on their way down to the lake with somebody's bed, and two archers behind them. Those with the bed have to set it down first
    id: 'bedbearers', at: 'bedbearers', name: 'the goblins with the bed', crews: [{ sees: 11, walks: 'bedbearers-walk', carries: true }, { sees: 6, walks: 'bedbearers-walk', carries: true, follows: { crew: 0, secs: 1.6 } }],
    who: [
      ['bedbearers', ARCH.swarmer, 1], ['bedbearers', ARCH.swarmer, 1, ROUND_YOU], ['bedbearers', ARCH.grabber, 1], ['bedbearers', ARCH.swarmer, 1], ['bedbearers', ARCH.caster, 0], ['bedbearers', ARCH.caster, 0],
    ],
    more: [['bedbearers', ARCH.swarmer, 0], ['bedbearers', ARCH.caster, 0]],
  },
  {
    // what became of the den in the reeds that the arms once kept dry: a pool, and those who lived there afloat on their beds (den.ts)
    id: 'oldden', at: 'oldden', name: 'the old den in the reeds', crews: [{ sees: 13 }],
    who: [
      ['oldden-0', ARCH.shaman, 0, 0, EL.life], ['oldden-1', ARCH.caster, 0], ['oldden-2', ARCH.caster, 0], ['oldden-3', ARCH.grabber, 0], ['oldden-4', ARCH.grabber, 0], ['oldden-5', ARCH.swarmer, 0], ['oldden-6', ARCH.swarmer, 0],
    ],
    more: [['oldden-7', ARCH.grabber, 0], ['oldden-8', ARCH.swarmer, 0]],
  },
  {
    // the knoll by the road, the one spot that stays dry there when the bell rings and the lake comes in (knoll.ts): goblins at its foot, who all know that
    id: 'lakeknoll', at: 'lakeknoll', name: 'the knoll by the road', offRoad: true,
    crews: [{ sees: 11 }],
    who: [
      ['lakeknoll-0', ARCH.wheeler, 0], ['lakeknoll-1', ARCH.swarmer, 0], ['lakeknoll-2', ARCH.swarmer, 0], ['lakeknoll-3', ARCH.swarmer, 0], ['lakeknoll-4', ARCH.swarmer, 0],
      ['lakeknoll-5', ARCH.swarmer, 0], ['lakeknoll-6', ARCH.caster, 0], ['lakeknoll-7', ARCH.caster, 0], ['lakeknoll-8', ARCH.grabber, 0],
    ],
    more: [['lakeknoll-9', ARCH.swarmer, 0], ['lakeknoll-10', ARCH.swarmer, 0], ['lakeknoll-11', ARCH.shieldbearer, 0]],
  },
  {
    // the drowned street: highwaymen at the doors of its good side, goblins across from them, and the party on the road between (tenants.ts)
    id: 'lakestreet', at: 'lakestreet', name: 'the drowned street',
    crews: [{ sees: 13 }, { sees: 9, follows: { crew: 0, secs: 3 } }],
    who: [
      ['lakestreet-0', ARCH.highwayman, 0], ['lakestreet-1', ARCH.highwayman, 0], ['lakestreet-2', ARCH.highwayman, 0],
      ['lakestreet-3', ARCH.brute, 1], ['lakestreet-4', ARCH.swarmer, 1], ['lakestreet-5', ARCH.swarmer, 1], ['lakestreet-6', ARCH.caster, 1],
    ],
    more: [['lakestreet-7', ARCH.swarmer, 1], ['lakestreet-8', ARCH.highwayman, 0]],
  },
  { id: 'calm-liv', at: 'liv', name: 'the ferrywoman', out: 'liv', crews: [], who: [], more: [] },
  { id: 'calm-liv-home', at: 'liv-home', name: 'the boat in the street', out: 'liv-home', crews: [], who: [], more: [] },
  { id: 'calm-reidar', at: 'reidar', name: 'the bell ringer', out: 'reidar', crews: [], who: [], more: [] },
  // ---- the land of the spare sun (land-tales.ts `cult`), and the pit, whose fight is its own (sun-land.ts)
  { id: 'calm-arvid', at: 'arvid', name: 'Arvid', out: 'calm-arvid', crews: [], who: [], more: [] },
  { id: 'calm-ragna', at: 'ragna', name: 'Ragna', out: 'calm-ragna', offRoad: true, crews: [], who: [], more: [] },
  { id: 'calm-supper', at: 'arvid', name: 'the supper', out: 'calm-supper', crews: [], who: [], more: [] },
  { id: 'calm-hill', at: 'hill', name: 'those who wait for the sun', out: 'calm-hill', offRoad: true, crews: [], who: [], more: [] },
  { id: 'pit', at: 'pit', name: 'the pit', offRoad: true, crews: [], who: [], more: [] },
  // ---- the land of the oath, whose knights, bridge and king are its own (oath-tale.ts, oath-land.ts)
  ...oathStops(ROUND_YOU, WORKS),
  // ---- the land of the supper bell (bell-tale.ts, bell-land.ts)
  ...bellStops(ROUND_YOU),
];

/** A whole number that belongs to a road's room and to `what`, the same in every world there. */
export const dealt = (room: string, what: string): number => { const s = `${room}/${what}`; let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };
const casts: Record<string, readonly Stop[]> = {};
/** A village's stop in a land that has more than one: its people stand at markers with the stop's name before them (tools/wilds/places.mjs). */
function ofItsOwn(s: Stop): Stop {
  const own = (at: string): string => (/^(raid|villager)/.test(at) ? `${s.id}-${at}` : at), place = (p: Place): Place => [own(p[0]), p[1], p[2], p[3], p[4]];
  return { ...s, out: s.out && own(s.out), who: s.who.map(place), more: s.more.map(place), crews: s.crews.map((c) => ({ ...c, comes: c.comes?.map(own) })), ...(s.runner ? { runner: { ...s.runner, to: own(s.runner.to) } } : {}) };
}
/**
 * STOPS as they are cast on the road of `room`. Two roads with the same stop needn't have the same people there: a land dealt from a
 * seed takes any of a stop's casts by its name, the prepared roads the first other one, and the first road ever played stays as it was.
 */
export function castFor(room: string, has: (marker: string) => boolean = () => false): readonly Stop[] {
  let all = casts[room];
  if (!all) {
    all = STOPS.map((s) => {
      const n = !s.or || room === 'trip' ? 0 : /^trip\d$/.test(room) ? 1 : dealt(room, s.id) % (s.or.length + 1);
      return n ? { ...s, who: s.who.map((p, q): Place => { const o = s.or![n - 1].find((x) => x[0] === q); return o ? [p[0], o[1], p[2], p[3], o[2]] : p; }) } : s;
    }).map((s) => {
      const tale = Object.keys(TALES).find((q) => has(`tale-${q}`)), { others, leads: all } = tale ? TALES[tale] : { others: {} as Tale['others'], leads: undefined }, other = others[s.id], leads = all?.[s.id];
      return other || leads ? { ...s, who: s.who.map((p, n): Place => (other?.who[n] ? [p[0], other.who[n], p[2], p[3]] : p)), ...(other?.all && { more: s.more.map((p): Place => [p[0], other.all!, p[2], p[3]]) }), ...(other?.faces && { faces: other.faces }), ...(other?.crews && { crews: other.crews }), ...(leads && { leads }), ...(other?.with && { with: other.with }), ...(other?.once ? { crews: s.crews.map(({ again, ...c }) => c) } : {}) } : s;
    }).map((s) => (has(`${s.id}-raid-0`) ? ofItsOwn(s) : s));
    casts[room] = all;
  }
  return all;
}

/** Is this a village at peace, with nobody to fight? */
export const isCalm = (s: Stop): boolean => s.id.startsWith('calm');

/** Crews a game master can have wait by the road: laid in a ring round one of the road's own `way-<n>` markers. Their order is their number in a move. */
export const CREWS: readonly Stop[] = [
  { id: 'scouts', name: 'Two goblins and a thrower', at: '', crews: [{ sees: 11 }], who: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.caster, 0]], more: [['', ARCH.swarmer, 0]] },
  { id: 'pack', name: 'A pack of goblins', at: '', crews: [{ sees: 10 }], who: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.grabber, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]] },
  { id: 'shields', name: 'A shield wall with throwers behind', at: '', crews: [{ sees: 11 }], who: [['', ARCH.shieldbearer, 0], ['', ARCH.shieldbearer, 0], ['', ARCH.caster, 0], ['', ARCH.caster, 0]], more: [['', ARCH.shieldbearer, 0]] },
  { id: 'brute', name: 'A brute and two goblins', at: '', crews: [{ sees: 11 }], who: [['', ARCH.brute, 0], ['', ARCH.grabber, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0], ['', ARCH.caster, 0]] },
  { id: 'grabbers', name: 'Two grabbers and two goblins', at: '', crews: [{ sees: 9 }], who: [['', ARCH.grabber, 0], ['', ARCH.grabber, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.grabber, 0]] },
  { id: 'shaman', name: 'A shaman with a guard', at: '', crews: [{ sees: 11 }], who: [['', ARCH.shaman, 0], ['', ARCH.shieldbearer, 0], ['', ARCH.grabber, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0]] },
];
