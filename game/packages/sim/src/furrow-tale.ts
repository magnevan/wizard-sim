/**
 * The people and the places of the long furrow as data: its tale (land-tales.ts), its stops (trip-stops.ts) and its people
 * (bystanders.ts), each put on those lists by a line of their own. What moves by its own rules, the bell and the ox, is furrow-land.ts;
 * where all of it lies is the generator's (tools/wilds/furrow-land.mjs). why: design/2026-12-29-the-long-furrow
 */
import { ARCH } from './archetypes';
import type { Crowd } from './bystanders';
import type { Tale } from './land-tales';
import type { Crew, Place, Stop } from './trip-stops';

const A = 0;
const WALKER = ARCH.rootwalker, SMALL = ARCH.rootling, BOAR = ARCH.boar, BIG_BOAR = ARCH.greatBoar;
/** Where a rootwalker that falls drops its pods: among a field's crop, and not at the power source. */
export const PODDED: readonly string[] = ['oatfield', 'village'];

const CAMP_CREWS: readonly Crew[] = [{ sees: 5.5 }, { sees: 5.5, follows: { crew: 0, secs: 4, heard: true } }];
export const FURROW_TALE: Tale = {
  opens: 'calm-turid',
  ends: 'farm',
  others: {
    // (all with their backs to whoever comes from anywhere but the furrow; whoever is struck first has a few seconds before the drum turns the others round)
    camp: { who: { 0: ARCH.swarmer, 1: ARCH.wheeler, 2: ARCH.firepot, 4: ARCH.drummer, 6: ARCH.firepot }, crews: CAMP_CREWS, faces: 'camp-view' },
    // (out of three fields: as many small ones, whose pods nobody got to, as big ones)
    village: { who: { 0: WALKER, 1: SMALL, 2: WALKER, 3: SMALL, 4: WALKER, 5: SMALL, 6: WALKER, 7: SMALL }, all: SMALL },
  },
  // (1 and 5 are fields again, and nobody carries a bell or wants one)
  over: ['oatfield', 'village', 'bell', 'roadhome'],
  packs: { camp: { who: [2, 3], says: ['Whose boots are these?'], answers: ["Everybody's."], runs: ["Everybody's!"] } },
  before: {
    village: { first: [[{ by: A, text: 'Nobody planted this.', secs: 2.6 }]], tells: [], words: ['Nobody planted this.'] },
  },
  // (whoever has met the power source's keeper knows about the stone, and she can be asked)
  turns: { on: ['springwell'], told: { 'calm-turid': { first: [[{ by: A, text: "One day, I said. He's never been late before.", secs: 4 }]], words: ["One day, I said. He's never been late before."] } } },
  after: {
    springwell: { first: [[{ by: A, text: "It's shut. I sleep beside it now.", secs: 3.6 }]], words: ["It's shut. I sleep beside it now."] },
    'calm-jostein': { first: [[{ by: A, text: "I sat down today. I'd forgotten how.", secs: 3.6 }]], words: ["I sat down today. I'd forgotten how."] },
    'calm-asta': { first: [[{ by: A, text: 'Now they want to sell them back.', secs: 3.2 }]], words: ['Now they want to sell them back.'] },
    village: { first: [[{ by: A, text: 'They all lay down in the rows. Every one.', secs: 3.4 }]], tells: [], words: ['Nobody planted this.'] },
  },
};

/** Those who have a turn with the bell, by their numbers at its stop; the others there walk beside whoever has it. */
export const RUNNERS = 3;
/** `goesRound`, `works`: trip-stops.ts ROUND_YOU and WORKS, handed over because that file reads this one first. */
export function furrowStops(goesRound: number, works: number): readonly Stop[] {
  const at = (name: string, arch: number, n: number, crew = 0, does = 0): Place[] => Array.from({ length: n }, (_, q) => [`${name}-${q}`, arch, crew, does]);
  return [
    {
      // yesterday's field near the start: they stand in the rows with their faces along the furrow
      id: 'oatfield', at: 'oatfield', name: "yesterday's field", crews: [{ sees: 8 }], faces: 'oatfield-view',
      who: at('oatfield', WALKER, 3),
      more: [['oatfield-3', WALKER, 0]],
    },
    {
      id: 'cabbages', at: 'cabbages', name: 'the cabbage farm', out: 'loft', crews: [{ sees: 9 }],
      who: at('cabbages', BOAR, 2),
      more: [['cabbages-2', BOAR, 0]],
    },
    {
      // goblins carry a field off by the cart. Two throw from up on the load, till it burns under them (furrow-land.ts)
      id: 'loading', at: 'loading', name: 'the field being loaded', crews: [{ sees: 10 }],
      who: [['loading-0', ARCH.caster, 0], ['loading-1', ARCH.caster, 0], ['loading-2', ARCH.swarmer, 0, works], ['loading-3', ARCH.grabber, 0, works], ['loading-4', ARCH.swarmer, 0, goesRound], ['loading-5', ARCH.shieldbearer, 0]],
      more: [['loading-6', ARCH.swarmer, 0]],
    },
    {
      // one carries the bell and the ox comes after it; two rested ones wait at the ends of the stretch. All of it moves (furrow-land.ts)
      id: 'bell', at: 'bell', name: 'the bell on the furrow', crews: [{ sees: 11 }],
      who: [['bell', ARCH.swarmer, 0], ['bell-end-0', ARCH.swarmer, 0], ['bell-end-1', ARCH.swarmer, 0], ['bell', ARCH.shieldbearer, 0], ['bell', ARCH.shieldbearer, 0], ['bell', ARCH.brute, 0]],
      more: [['bell', ARCH.swarmer, 0]],
    },
    {
      // nobody is there until somebody has taken the bell. Whatever they have goes at whoever carries it
      id: 'roadhome', at: 'roadhome', name: 'the log fence on the road home', crews: [{ sees: 16 }],
      who: [['roadhome-0', ARCH.boltcart, 0], ['roadhome-1', ARCH.caster, 0], ['roadhome-2', ARCH.caster, 0], ['roadhome-3', ARCH.shieldbearer, 0], ['roadhome-4', ARCH.swarmer, 0], ['roadhome-5', ARCH.swarmer, 0]],
      more: [['roadhome-6', ARCH.caster, 0]],
    },
    {
      // Eivind at the village's power source, which has more Life than it can hold. They run for its arms and not for you, till you strike them or cast Life (furrow-land.ts)
      id: 'springwell', at: 'springwell', name: 'the overflowing power source', out: 'eivind',
      crews: [{ sees: 2.5 }, { sees: 2.5, comes: ['springwell-from-0', 'springwell-from-1'], follows: { crew: 0, secs: 7 } }],
      who: [...at('springwell', WALKER, 4, 0, works), ['springwell-0', WALKER, 1], ['springwell-1', WALKER, 1]],
      more: [['springwell-2', WALKER, 1]],
    },
    {
      id: 'wallow', at: 'wallow', name: 'the wallow', crews: [{ sees: 8 }], // (it is wet, and no thorns grow there: furrow-land.ts)
      who: [['wallow-0', BIG_BOAR, 0], ['wallow-1', BOAR, 0]],
      more: [['wallow-2', BOAR, 0]],
    },
    // a quiet yard with a hook. It is over when the bell hangs there (furrow-land.ts); THE LAST FIGHT, the yoke, goes here
    { id: 'farm', at: 'farm', name: "Turid's farm", crews: [], who: [], more: [] },
    { id: 'calm-turid', at: 'turid', name: 'the woman with the halter', out: 'turid', crews: [], who: [], more: [] },
    { id: 'calm-turid-home', at: 'turid-home', name: 'Turid', out: 'turid-home', crews: [], who: [], more: [] },
    { id: 'calm-jostein', at: 'jostein', name: 'Jostein', out: 'jostein', crews: [], who: [], more: [] },
    { id: 'calm-asta', at: 'asta', name: 'Asta', out: 'asta', crews: [], who: [], more: [] },
    { id: 'calm-runner', at: 'sleeper', name: 'a goblin asleep', out: 'sleeper', crews: [], who: [], more: [] },
  ];
}

const NOWHERE = { by: A, text: '', secs: 0 } as const;
/** `says`: one line, and the same again in passing. */
const says = (text: string, secs: number): Pick<Crowd, 'first' | 'words'> => ({ first: [[{ by: A, text, secs }]], words: [text] });
export const FURROW_CROWDS: readonly Crowd[] = [
  { id: 'calm-turid', caught: [], calm: true, stays: true, cast: [1], names: ['Turid'], when: 'before', ...says('Have you seen an ox? Brown. Quite small.', 3.8), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-turid-home', caught: [], calm: true, stays: true, cast: [1], names: ['Turid'], when: 'after', first: [[{ by: A, text: "Well. You're late.", secs: 3 }, { by: A, text: 'He was small when he left.', secs: 3 }]], words: ['He was small when he left.'], tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-jostein', caught: [], calm: true, stays: true, cast: [0], names: ['Jostein'], ...says('We asked for one good harvest. This is the eleventh.', 4), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-asta', caught: [], calm: true, stays: true, cast: [5], names: ['Asta'], ...says('Goblins came and bought sacks. Empty ones!', 3.6), tells: [], else: NOWHERE, gift: [] },
  { id: 'springwell', caught: [0], stays: true, cast: [6], names: ['Eivind'], ...says('I told her to leave that stone where it came up. Then I held the lamp for her.', 5), tells: [], else: NOWHERE, gift: [] },
  { id: 'cabbages', caught: [0, 1], stays: true, cast: [4, 2], names: ['A farmer', 'A farmer'], ...says("It didn't even look at us. It was working.", 3.8), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-runner', caught: [], calm: true, stays: true, sleeps: true, cast: [15], names: ['Goblin'], when: 'after', first: [[]], words: [], tells: [], else: NOWHERE, gift: [] },
];
