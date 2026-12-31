/**
 * The people and the places of "The supper bell" as data: its tale (land-tales.ts), its stops (trip-stops.ts) and its people (bystanders.ts),
 * each put on those lists by a line of their own. What moves by its own rules, the troll who comes along the chain, whoever knocks for it,
 * the dead watchmen and the pot, is bell-land.ts; where all of it lies is the generator's (tools/wilds/bell-land.mjs).
 * why: design/2026-12-30-the-supper-bell-on-its-land
 */
import { ARCH } from './archetypes';
import type { Crowd } from './bystanders';
import type { Tale } from './land-tales';
import type { Stop } from './trip-stops';

const A = 0, O = 1;

export const BELL_TALE: Tale = {
  opens: 'calm-kaja',
  ends: 'stronghold',
  others: {
    // (the looters carry out what the troll opens for them: who drums in other villages has nobody left to call here)
    village: { who: { 5: ARCH.shieldbearer } },
  },
  // (they worked for the Cook. Those dug in below don't believe it, and nobody has told the watchmen)
  over: ['quilt', 'goatroad', 'chainbridge', 'village', 'trollpot', 'trollhollow'],
  packs: {
    lastfold: { who: [0, 1], says: ['Do we smell? Be honest.', "We're looking for something in turnips."], answers: ['He came right up to me. He only wanted to smell my hat.'], runs: ['Leave the drum!'] },
    fleeces: { who: [0, 1], says: ["We've washed twice. Do we smell? Be honest."], answers: ['You smell of sheep now. It was a good idea.'], runs: ['Not in the wet ones!'] },
  },
  before: {
    'calm-kaja': { tells: [{ stop: 'village', say: { by: A, text: "Anders is headman, {way} of here. It was at their storehouse all night.", secs: 4.4 } }] },
    'calm-sigurd': { tells: [{ stop: 'trollhollow', say: { by: A, text: "She'd go up with a pot, {way} of here. Every Thursday, in all weathers.", secs: 4.4 } }] },
    'calm-anders': { tells: [{ stop: 'village', say: { by: A, text: 'Knock on the other side of the green, and it leaves the store alone. Then run.', secs: 4.8 } }] },
    'calm-gunvor': { tells: [{ stop: 'trollhollow', say: { by: A, text: 'They take the bowl away before he\'s done, {way} of here. Let him finish!', secs: 4.8 } }] },
    'calm-torleif': { tells: [{ stop: 'watchgraves', say: { by: A, text: "The old watchmen lie {way} of here. They knew what it was for.", secs: 4.2 } }, { stop: 'stronghold', say: { by: A, text: 'All the sheep go up there, {way} of here. Nothing comes down but the smell.', secs: 4.8 } }] },
  },
  after: {
    'calm-kaja': { first: [[{ by: A, text: "I've got my quilt back. It smells of iron.", secs: 3.6 }]], tells: [], words: ["I've got my quilt back. It smells of iron.", 'I slept in a bed. In a nightgown.'] },
    'calm-sigurd': { first: [[{ by: A, text: "She was pretty. I've apologised for both.", secs: 3.8 }]], tells: [], words: ["She was pretty. I've apologised for both."] },
    'calm-torleif': { first: [[{ by: A, text: 'One for snow, two for lost. Three is taken.', secs: 3.6 }]], tells: [], words: ['One for snow, two for lost. Three is taken.', 'Four? Nobody here uses four.'] },
    village: { first: [[{ by: A, text: "He walked straight past me. He's got a very wet nose.", secs: 4 }]], tells: [], words: ['We put the butter back. What there was.', "I've oiled the storehouse door. I don't know why. There isn't a wall."] },
  },
};

const calm = (id: string, at: string, name: string): Stop => ({ id, at, name, out: at, crews: [], who: [], more: [] });
/** `goesRound`: trip-stops.ts ROUND_YOU, handed over because that file reads this one first. */
export function bellStops(goesRound: number): readonly Stop[] {
  const S = ARCH.swarmer, C = ARCH.caster, G = ARCH.grabber, D = ARCH.shieldbearer;
  return [
    // Kaja's quilt is tied round the link by her house. They want it off, and a hammer there (bell-land.ts: who pulls at it, and then who knocks)
    {
      id: 'quilt', at: 'quilt', name: "Kaja's quilt on the chain", crews: [{ sees: 12, near: 19 }, { sees: 9, comes: ['quilt-from-1', 'quilt-from-0'], follows: { crew: 0, secs: 5 } }],
      who: [['quilt-0', S, 0], ['quilt-1', S, 0], ['quilt-2', S, 0], ['quilt-3', S, 1], ['quilt-4', S, 1]],
      more: [['quilt-3', C, 1], ['quilt-1', S, 0], ['quilt-4', S, 1, goesRound]],
    },
    // all the goats in the pass on one sledge, on their way uphill to the Cook, with a brute before it and two archers after
    {
      id: 'goatroad', at: 'goatroad', name: 'the sledge full of goats', crews: [{ sees: 11, walks: 'goatroad-walk', carries: true }],
      who: [['goatroad', ARCH.brute, 0], ['goatroad', S, 0], ['goatroad', S, 0], ['goatroad', S, 0], ['goatroad', C, 0], ['goatroad', C, 0]],
      more: [['goatroad', S, 0], ['goatroad', C, 0], ['goatroad', D, 0]],
    },
    // goblins at both ends of the bridge, and beyond it the one who will knock
    {
      id: 'chainbridge', at: 'chainbridge', name: 'the bridge by the chain', crews: [{ sees: 9, near: 17 }, { sees: 9, near: 17 }],
      who: [['chainbridge-0', D, 0], ['chainbridge-1', S, 0], ['chainbridge-2', C, 0], ['chainbridge-3', D, 1], ['chainbridge-4', S, 1], ['chainbridge-5', C, 1]],
      more: [['chainbridge-1', S, 0], ['chainbridge-4', S, 1]],
    },
    // three guides keep the last full fold in the pass, and goblins come at it from two sides for as long as somebody drums them on
    {
      id: 'lastfold', at: 'lastfold', name: 'the last full sheepfold', with: [['lastfold-held-0', ARCH.soldier], ['lastfold-held-1', ARCH.soldier], ['lastfold-held-2', ARCH.soldier]],
      crews: [{ sees: 12, near: 20 }, { sees: 12, comes: ['lastfold-from-0'], follows: { crew: 0, secs: 3 }, again: { every: 12, most: 3, by: [2] } }, { sees: 12, comes: ['lastfold-from-1'], follows: { crew: 1, secs: 2 } }],
      who: [['lastfold-0', S, 0], ['lastfold-1', S, 0], ['lastfold-drum', ARCH.drummer, 0], ['lastfold-0', S, 1], ['lastfold-0', S, 1], ['lastfold-0', D, 1], ['lastfold-1', S, 2, goesRound], ['lastfold-1', C, 2], ['lastfold-1', G, 2, goesRound], ['lastfold-0', C, 1], ['lastfold-1', ARCH.brute, 2, goesRound]],
      more: [['lastfold-1', C, 2], ['lastfold-0', S, 1, goesRound], ['lastfold-0', D, 1]],
    },
    // fleeces hung to dry by the stream, grabbers behind them, and pots of fire above. They have wrapped their own link up (any spell strips it)
    {
      id: 'fleeces', at: 'fleeces', name: 'the fleece yard', crews: [{ sees: 12, near: 15 }, { sees: 4, hides: true, follows: { crew: 0, secs: 16 } }],
      who: [['fleeces-0', ARCH.firepot, 0], ['fleeces-1', ARCH.firepot, 0], ['fleeces-2', G, 1], ['fleeces-3', G, 1], ['fleeces-4', G, 1], ['fleeces-5', S, 0]],
      more: [['fleeces-5', S, 0], ['fleeces-3', G, 1], ['fleeces-0', C, 0]],
    },
    // four of them are off with the pot before the troll is done with it
    {
      id: 'trollpot', at: 'trollpot', name: 'the four with the pot', offRoad: true, crews: [{ sees: 11, walks: 'trollpot-walk', carries: true }],
      who: [['trollpot', S, 0], ['trollpot', S, 0], ['trollpot', S, 0], ['trollpot', S, 0], ['trollpot', D, 0], ['trollpot', C, 0]],
      more: [['trollpot', C, 0], ['trollpot', G, 0]],
    },
    // and with the pot back by the bowls, it is for whoever knocks to let him finish. All of it is bell-land.ts: nobody is on this list
    { id: 'trollhollow', at: 'trollhollow', name: "the troll's hollow", offRoad: true, crews: [], who: [], more: [] },
    // goblins who fled the Cook and have dug in across the road, with everything they have pointing uphill
    {
      id: 'dugin', at: 'dugin', name: 'the ones who ran away', crews: [{ sees: 11 }, { sees: 9, follows: { crew: 0, secs: 4 } }], faces: 'dugin-up',
      who: [['dugin-0', ARCH.boltcart, 0], ['dugin-1', ARCH.shaman, 0], ['dugin-2', S, 0], ['dugin-3', S, 0], ['dugin-4', D, 1], ['dugin-5', S, 1, goesRound]],
      more: [['dugin-2', S, 0], ['dugin-5', C, 1]],
    },
    // two watchmen under their arch. When one falls the other knocks him up again
    { id: 'watchgraves', at: 'watchgraves', name: "the watchmen's graves", crews: [{ sees: 8 }], who: [['watchgraves-0', ARCH.deadKnight, 0], ['watchgraves-1', ARCH.deadKnight, 0]], more: [['watchgraves-2', ARCH.skeleton, 0], ['watchgraves-3', ARCH.skeleton, 0]] },
    { id: 'stronghold', at: 'cook-gate', name: "the Cook's stronghold", offRoad: true, crews: [], who: [], more: [] },
    calm('calm-kaja', 'kaja', 'Kaja'), calm('calm-sigurd', 'sigurd', 'Sigurd'), calm('calm-anders', 'anders', 'Anders'), calm('calm-gunvor', 'gunvor', 'Gunvor'), calm('calm-torleif', 'torleif', 'Torleif'), calm('calm-thursday', 'thursday', 'the washtub'),
  ];
}

const NOWHERE = { by: A, text: '', secs: 0 } as const;
const one = (id: string, who: number, name: string, text: string, secs: number, more: Partial<Crowd> = {}): Crowd => ({ id, caught: [], calm: true, stays: true, cast: [who], names: [name], first: [[{ by: A, text, secs }]], words: [text], tells: [], else: NOWHERE, gift: [], ...more });
export const BELL_CROWDS: readonly Crowd[] = [
  one('calm-kaja', 1, 'Kaja', 'I slept in the hay. The chain has my quilt.', 3.8, { words: ['If it rings here, he comes here.', 'I slept in the hay. The chain has my quilt.'] }),
  one('calm-sigurd', 5, 'Sigurd', 'Gunvor says she feeds a troll. She also says she was pretty once.', 4.8),
  one('calm-anders', 9, 'Anders', 'She told us in October. I sent her some soup. Now nobody dares go.', 4.8, { when: 'before' }),
  one('calm-gunvor', 2, 'Gunvor', "He isn't wicked. He's never full.", 3.6, { when: 'before', seated: true, rooted: true, words: ['Three knocks. Slowly. He thinks fast ones are rude.', "He isn't wicked. He's never full."] }),
  one('calm-torleif', 8, 'Torleif', 'Two knocks was for lost. Now we just lose them.', 4),
  // (three slow knocks came up from the village, and he walked down to them)
  { id: 'calm-thursday', caught: [], calm: true, stays: true, rooted: true, cast: [9, 2], names: ['Anders', 'Gunvor'], when: 'after', first: [[{ by: A, text: 'Every Thursday. My turn until I die.', secs: 3.4 }, { by: O, text: 'Smaller lumps, Anders.', secs: 2.6 }]], words: ['Every Thursday. My turn until I die.', 'Smaller lumps, Anders.'], tells: [], else: NOWHERE, gift: [] },
];
