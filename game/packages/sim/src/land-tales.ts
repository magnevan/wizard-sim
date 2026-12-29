/**
 * What a land's trouble makes of the people and the stops on it. The generator deals the trouble (tools/wilds/land-story.mjs) and leaves
 * the marker `tale-<trouble>`; everything here is data for it, so another story is another entry. It ends when the stop `ends` is beaten.
 * People: a crowd of bystanders.ts says what is here in place of its own words, before the end and after it. Stops: with the end, those
 * `over` that the party hasn't come to have nobody left, and at those of `packs` only a few are left, who are packing up.
 * why: design/2026-12-28-the-taken
 */
import { ARCH } from './archetypes';
import type { Saying } from './folk';

/** What a crowd says instead of its own; what is left out stays as it was. */
export interface Told { readonly first?: readonly (readonly Saying[])[]; readonly gift?: readonly Saying[]; readonly words?: readonly string[]; readonly tells?: readonly { readonly stop: string; readonly say: Saying }[] } // (`tells`: they point the way as they say it)
/** Who of a stop is still there, by their numbers in its list, what the first of them says as you come near, and what the last ones say as they run. */
export interface Packs { readonly who: readonly number[]; readonly says: readonly string[]; readonly runs: readonly string[] }
/** Who stands at places of a stop's list instead of its own, by their numbers; `once`: its crew that comes again and again comes one time. */
export interface Others { readonly who: Readonly<Record<number, number>>; readonly once?: boolean }
export interface Tale {
  readonly ends: string;
  readonly others: Readonly<Record<string, Others>>;
  readonly over: readonly string[];
  readonly packs: Readonly<Record<string, Packs>>;
  readonly before: Readonly<Record<string, Told>>;
  readonly after: Readonly<Record<string, Told>>;
}

const A = 0, O = 1;
export const TALES: Readonly<Record<string, Tale>> = {
  /** Goblins carry people off to a man at the old stones. They signed his book for their wages, and whoever is in it gets up again when he reads it out. */
  taking: {
    ends: 'barrow',
    others: {
      // (one man calls the dead here, and he isn't in the village: a knight leads them there)
      besieged: { who: { 4: ARCH.deadKnight, 5: ARCH.skeleton }, once: true },
      // (goblins signed too: with everybody called from the top, so are those you killed)
      barrow: { who: { 15: ARCH.swarmer, 18: ARCH.swarmer, 20: ARCH.grabber } },
    },
    // (the ones in the woods and at the bridge work for themselves by now, and haven't heard)
    over: ['besieged', 'march', 'barricade', 'brawl', 'carried'],
    packs: {
      camp: { who: [2, 3, 7], says: ["We're not here. We left this morning.", "He paid up to Friday. It's Saturday.", "Don't look at me. I only signed."], runs: ['Leave the tent!', "It isn't worth it! It isn't even my tent!"] },
      cutters: { who: [0, 1], says: ["We're not cutting. We're packing.", 'Are you the ones who shut the book? Good.'], runs: ['Keep the axe!'] },
      diggers: { who: [0, 2], says: ["We're putting them back! Look! Back!", "Nobody's paying for these any more."], runs: ['Fill it in yourself, then!'] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "Oren went to market on Tuesday. It's Saturday. It isn't a big market.", secs: 4.6 }, { by: O, text: "There's goblins on the road. They don't take the goods. They take the people.", secs: 4.6 }]],
        words: ["If you meet a tall man with a goose, that's Oren.", 'We go to the well in pairs now.', "They left my cousin's purse lying in the road. Full.", "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: "The miller's girl is out on the road with her cart. She won't come in.", secs: 4.4 }, { by: O, text: 'They had her brother off it. In broad daylight.', secs: 3.6 }]],
      },
      besieged: {
        first: [[{ by: A, text: 'That one by the well is my grandfather. We buried him in the spring.', secs: 4.4 }, { by: O, text: "He came for my brother by name. He had it in a book.", secs: 4 }]],
        tells: [{ stop: 'barrow', say: { by: A, text: "He's at the old stones with it, {way} of here. The dead only do as they're told.", secs: 5 } }],
      },
    },
    after: {
      calm: {
        first: [[{ by: A, text: "Oren's back. He says the market was closed.", secs: 3.6 }, { by: O, text: 'He walked in with the goose under his arm and asked what was for supper.', secs: 4.2 }]],
        tells: [],
        words: ["Oren's back. He says the market was closed.", 'I went to the well by myself this morning. Twice.', "There's some in the woods who haven't heard he's gone. Mind yourself.", "Goblins went by with a wardrobe. They said good day.", "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: 'They came down the road this morning, all of them, on their own feet.', secs: 4 }, { by: O, text: "The goblins? They're leaving. One of them paid me for the hen.", secs: 4 }]],
        tells: [],
        words: ["We've had no trouble here. Touch wood.", 'The road sounds like a road again.', "Mind the beans. They're just coming up.", "One of them paid me for the hen. A goblin!"],
      },
      besieged: {
        first: [[{ by: A, text: 'They lay down. In the middle of the street, all of them at once.', secs: 4 }, { by: O, text: "Grandfather's back where he belongs. We've put a heavier stone on.", secs: 4.2 }]],
        tells: [],
        words: ["Grandfather's back where he belongs. We've put a heavier stone on.", "We'll bury them properly this time.", 'I still count them at night. It comes out right now.', 'Thank you. I mean it.'],
      },
    },
  },
};
