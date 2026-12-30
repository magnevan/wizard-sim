/**
 * The people and the places of "The oath" as data: its tale (land-tales.ts), its stops (trip-stops.ts) and its people (bystanders.ts), each
 * put on those lists by a line of their own. What moves by its own rules, the knights, the row on the bridge and the king, is oath-land.ts;
 * where all of it lies is the generator's (tools/wilds/oath-land.mjs). why: design/2026-12-30-the-oath-on-its-land
 */
import { ARCH } from './archetypes';
import type { Crowd } from './bystanders';
import type { Tale } from './land-tales';
import type { Place, Stop } from './trip-stops';

const A = 0, O = 1;
const LEVY = ARCH.skeleton;
/** Where w.oath.land (oath-land.ts) has a bit for each knight that has been won. */
export const WON_BITS = 0;

export const OATH_TALE: Tale = {
  opens: 'calm-ingrid',
  ends: 'hollow',
  gives: 'crown', // (Yrsa does, at the hill: oath-land.ts)
  others: {
    // the levy going from house to house for doors: nobody calls them here, and no knight is with them
    besieged: { who: { 4: LEVY, 5: LEVY }, once: true },
  },
  // (his army is dismissed everywhere at once; goblins and robbers don't care who is king, and the drummer drums too loudly to hear that it is over)
  over: ['whitepath', 'besieged'],
  packs: { stonecamp: { who: [1, 2, 4], says: ['Somewhere with nobody under it, this time.'], answers: ['I said that about the last one.'], runs: ['Keep the table!'] } },
  // (who knows where one of the knights stands points the way there: their lines are bystanders.ts's OATH_CROWDS below)
  before: {
    'calm-ingrid': { tells: [{ stop: 'cutting', say: { by: A, text: "He's in the road, {way} of here. He won't move. He's very polite about it.", secs: 4.8 } }] },
    'calm-steinar': { tells: [{ stop: 'sheepfold', say: { by: A, text: "Two of them made lovely gateposts. That's {way} of here, at the sheepfold.", secs: 4.6 } }, { stop: 'stonecamp', say: { by: A, text: "The goblins had one off me. For a table! They're {way} of here.", secs: 4.2 } }, { stop: 'cutting', say: { by: A, text: "One was a milestone, {way} of here. It said four.", secs: 4 } }] },
    'calm-aksel': { tells: [{ stop: 'hollow', say: { by: A, text: 'They carry them up to the white hill, {way} of here. All the doors.', secs: 4.4 } }] },
    'calm-berta': { tells: [{ stop: 'smallbarrows', say: { by: A, text: "Somebody drums at night, {way} of here. He's rather good.", secs: 4 } }] },
  },
  // (he is out of her road: she saw it, and she says so)
  turns: {
    on: ['cutting'],
    told: { 'calm-ingrid': { first: [[{ by: A, text: "He moved! And he said good morning to the cake.", secs: 3.6 }]], tells: [{ stop: 'doorbridge', say: { by: A, text: "I'll come when the bridge is clear. It's {way} of here, and it's full of doors.", secs: 4.8 } }], words: ["I'll come when the road's quiet. It's a dry cake. It keeps."] } },
  },
  after: {
    calm: { first: [[{ by: A, text: "The doors are coming back. We've been sent somebody's barn door.", secs: 4.4 }, { by: O, text: "It's a better door than ours was.", secs: 3 }]], tells: [], words: ["The doors are coming back. We've been sent somebody's barn door.", "Mind the beans. They're just coming up."] },
    'calm-steinar': { first: [[{ by: A, text: "I've cut new ones. They say how far it is. That's all they do.", secs: 4.6 }]], words: ["They say how far it is. That's all they do."] },
    'calm-berta': { first: [[{ by: A, text: 'Not a sound. I slept till noon.', secs: 3 }]], words: ['Not a sound. I slept till noon.'] },
    besieged: { first: [[{ by: A, text: 'There goes Ingrid! Go and look at them, with their swords up!', secs: 4, knights: true }, { by: A, text: 'There goes Ingrid, down the street and back. She says it was a small wedding she wanted.', secs: 4.8, knights: false }]], tells: [], words: ['We never knew there was anybody under that hill.'] },
  },
};

/** The knights that can be won, by what they are asked with: the stop they stand at, their number in its `who`. Their order is their bit in what the land remembers. */
export const SWORN = [
  { id: 'cutting', stop: 'cutting', n: 0 }, { id: 'spear', stop: 'sheepfold', n: 0 }, { id: 'shield', stop: 'sheepfold', n: 1 }, { id: 'camp', stop: 'stonecamp', n: 0 }, { id: 'counts', stop: 'steinar', n: 0 },
] as const;

const calm = (id: string, at: string, name: string, out = at): Stop => ({ id, at, name, out, crews: [], who: [], more: [] });
/** `goesRound`, `works`: trip-stops.ts ROUND_YOU and WORKS, handed over because that file reads this one first. */
export function oathStops(goesRound: number, works: number): readonly Stop[] {
  const at = (name: string, arch: number, from: number, n: number, crew = 0, does = 0): Place[] => Array.from({ length: n }, (_, q) => [`${name}-${from + q}`, arch, crew, does]);
  return [
    // he lets nobody by who can't beat him, and gets up once more for every friend you have with you
    { id: 'cutting', at: 'cutting', name: 'the knight in the cutting', crews: [{ sees: 9 }], who: [['cutting-0', ARCH.oathSword, 0]], more: [] },
    // the levy hold it with a door each. All of it is oath-land.ts: nobody is on this list
    { id: 'doorbridge', at: 'doorbridge', name: 'the doors on the bridge', crews: [], who: [], more: [] },
    { id: 'sheepfold', at: 'sheepfold', name: 'the brothers at the sheepfold', crews: [{ sees: 8 }], who: [['sheepfold-0', ARCH.oathSpear, 0], ['sheepfold-1', ARCH.oathShield, 0]], more: [] },
    // goblins sat down to eat at his gravestone, and he has got up out of the ground in the middle of them
    {
      id: 'stonecamp', at: 'stonecamp', name: 'the table in the goblin camp', crews: [{ sees: 11 }, { sees: 6, follows: { crew: 0, secs: 6 } }],
      who: [['stonecamp-0', ARCH.oathSword, 1], ['stonecamp-1', ARCH.caster, 0], ['stonecamp-2', ARCH.caster, 0], ['stonecamp-3', ARCH.swarmer, 0], ['stonecamp-5', ARCH.swarmer, 0, goesRound]],
      more: [['stonecamp-4', ARCH.shieldbearer, 0], ['stonecamp-7', ARCH.swarmer, 0], ['stonecamp-6', ARCH.caster, 0], ['stonecamp-3', ARCH.swarmer, 0, goesRound]],
    },
    // the levy want Steinar's door, and the knight stands by until they are done with (oath-land.ts wakes him)
    {
      id: 'steinar', at: 'steinar', name: 'the knight who counts', crews: [{ sees: 9 }, { sees: 0.01 }],
      who: [['steinar-0', ARCH.oathSword, 1], ['steinar-1', LEVY, 0, works], ['steinar-2', LEVY, 0, works], ['steinar-3', LEVY, 0], ['steinar-5', LEVY, 0, goesRound]],
      more: [['steinar-4', LEVY, 0], ['steinar-6', LEVY, 0, goesRound]],
    },
    // those on the road up to the hill with a cart of forks and doors: beaten, the king gets one door fewer
    {
      id: 'whitepath', at: 'whitepath', name: 'the levy with the cart', crews: [{ sees: 9, walks: 'whitepath-walk' }, { sees: 9, comes: ['whitepath-from-1', 'whitepath-from-0'], follows: { crew: 0, secs: 9, heard: true } }],
      who: [...Array.from({ length: 6 }, (_, q): Place => ['whitepath', LEVY, 0, q % 3 === 2 ? goesRound : 0]), ['whitepath', LEVY, 1], ['whitepath', LEVY, 1], ['whitepath', LEVY, 1, goesRound]],
      more: [['whitepath', LEVY, 0], ['whitepath', LEVY, 1], ['whitepath', LEVY, 0, goesRound]],
    },
    // as long as their drummer drums, they keep getting up
    {
      id: 'smallbarrows', at: 'smallbarrows', name: 'the drummer at the small barrows', offRoad: true,
      crews: [{ sees: 9 }, { sees: 9, rises: true, follows: { crew: 0, secs: 1.5 }, again: { every: 12, most: 2, by: [0], binds: { grows: 1, crowd: 9 } } }],
      who: [['smallbarrows-0', ARCH.deadDrummer, 0], ['smallbarrows-1', LEVY, 0], ...at('smallbarrows-grave', LEVY, 0, 3, 1)],
      more: [['smallbarrows-2', LEVY, 0], ['smallbarrows-grave-3', LEVY, 1], ['smallbarrows-3', LEVY, 0], ['smallbarrows-grave-4', LEVY, 1], ['smallbarrows-grave-5', LEVY, 1, goesRound]],
    },
    { id: 'hollow', at: 'hollow', name: "King Sverre's hill", offRoad: true, crews: [], who: [], more: [] },
    calm('calm-ingrid', 'ingrid', 'the baker with the wedding cake'), calm('calm-steinar', 'steinar-home', 'Steinar', 'calm-steinar'),
    calm('calm-aksel', 'aksel', 'Aksel'), calm('calm-berta', 'berta', 'Berta'), calm('calm-wedding', 'wedding', 'the wedding'),
  ];
}

const NOWHERE = { by: A, text: '', secs: 0 } as const;
const says = (text: string, secs: number): Pick<Crowd, 'first' | 'words'> => ({ first: [[{ by: A, text, secs }]], words: [text] });
/** Ingrid's number in the client's TRIP_FOLK: the innkeeper's body (7) in a paint of her own. */
export const BRIDE = 24;
export const OATH_CROWDS: readonly Crowd[] = [
  { id: 'calm-ingrid', caught: [], calm: true, stays: true, cast: [BRIDE], names: ['Ingrid'], when: 'before', ...says("Everybody is over there. I'm over here. With the cake.", 4.2), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-steinar', caught: [], calm: true, stays: true, rooted: true, cast: [3], names: ['Steinar'], ...says('They were just lying there! Five of them, all the same size!', 4.4), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-aksel', caught: [], calm: true, stays: true, cast: [0], names: ['Aksel'], when: 'before', ...says('He knocked first. Then he took the door.', 3.6), tells: [], else: NOWHERE, gift: [] },
  { id: 'calm-berta', caught: [], calm: true, stays: true, cast: [2], names: ['Berta'], ...says('Good King Sverre? He knocks sometimes. We thought it was friendly.', 4.8), tells: [], else: NOWHERE, gift: [] },
  // (they walk down the street between the knights and back: view3d/oath-people.ts has the swords raised)
  { id: 'calm-wedding', caught: [], calm: true, stays: true, rooted: true, aisle: 'wedding-aisle', cast: [BRIDE, 0], names: ['Ingrid', 'Aksel'], when: 'after', first: [[{ by: A, text: 'It was dry. Nobody said a word.', secs: 3 }, { by: O, text: 'They came to the wedding. I never even asked them.', secs: 4, knights: true }, { by: O, text: 'She came to the wedding. I never even asked her.', secs: 4, knights: false }]], words: ['It was dry. Nobody said a word.', "I've got my door back. It has a dent in it now."], tells: [], else: NOWHERE, gift: [] },
];
