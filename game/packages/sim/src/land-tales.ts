/**
 * What a land's trouble makes of the people and the stops on it. The generator deals the trouble (tools/wilds/land-story.mjs) and leaves
 * the marker `tale-<trouble>`; everything here is data for it, so another story is another entry. It ends when the stop `ends` is beaten.
 * People: a crowd of bystanders.ts says what is here in place of its own words, before the end and after it. Stops: with the end, those
 * `over` that the party hasn't come to have nobody left, and at those of `packs` only a few are left, who are packing up.
 * why: design/2026-12-28-the-taken, design/2026-12-29-the-gang, design/2026-12-29-the-lamps, design/2026-12-29-the-lake-stands-aside
 */
import { ARCH } from './archetypes';
import { HOUR } from './day';
import type { Saying } from './folk';
import type { WearId } from './worn';
import { FURROW_TALE } from './furrow-tale';
import { OATH_TALE } from './oath-tale';
import { BELL_TALE } from './bell-tale';
import type { Crew } from './trip-stops';

/** What a crowd says instead of its own; what is left out stays as it was. */
export interface Told { readonly hush?: readonly string[]; readonly asleep?: readonly number[]; readonly hands?: Saying; readonly first?: readonly (readonly Saying[])[]; readonly gift?: readonly Saying[]; readonly words?: readonly string[]; readonly tells?: readonly { readonly stop: string; readonly say: Saying }[] } // (`hands`: said before what they give else, whatever they gave before; `tells`: they point the way as they say it; `hush`: as in Crowd; `asleep`: by place, those who have sat down to sleep)
/** Who of a stop is still there, by their numbers in its list, what the first of them says as you come near, and what the last ones say as they run. */
export interface Packs { readonly who: readonly number[]; readonly says: readonly string[]; /** What the second of them says back, by the line. */ readonly answers?: readonly string[]; readonly runs: readonly string[] }
/** Who stands at places of a stop's list instead of its own, by their numbers; `once`: its crew that comes again and again comes one time; `all`: everybody a friend adds is this one; `crews`: these for its own; `faces`: Stop.faces; `with`: who stands with the party there. */
export interface Others { readonly who: Readonly<Record<number, number>>; readonly once?: boolean; readonly all?: number; readonly crews?: readonly Crew[]; readonly faces?: string; readonly with?: readonly (readonly [at: string, arch: number])[] }
/** Somebody at a stop who has a name: their number in its list, times their kind's own health, and what they say as they notice the party and then as each later crew of theirs does. */
export interface Lead { readonly n: number; readonly name: string; readonly health: number; readonly says: readonly string[] }
export interface Tale {
  /** The crowd that begins to tell it: the map points to them until they have (map: land-map.ts). */
  readonly opens: string;
  readonly ends: string;
  readonly others: Readonly<Record<string, Others>>;
  readonly over: readonly string[];
  readonly packs: Readonly<Record<string, Packs>>;
  readonly leads?: Readonly<Record<string, Lead>>;
  readonly before: Readonly<Record<string, Told>>;
  /** With any of the stops `on` beaten, crowds say these instead of `before`, until the end. */
  readonly turns?: { readonly on: readonly string[]; readonly told: Readonly<Record<string, Told>> };
  /** What crowd `id` says instead once the party has beaten those it called (barn.ts), whatever else has happened. */
  readonly done?: { readonly id: string; readonly told: Told & { readonly first: NonNullable<Told['first']> } };
  readonly after: Readonly<Record<string, Told>>;
  /** The land's own hours, as TRIP.hours: [share of the ground covered, hour]. With HOUR.late there is a night to walk about in, which lasts until they sleep, and a camp they leave unslept in brings it on. */
  readonly hours?: readonly (readonly [number, number])[];
  /** What somebody gives the party once it is over, as they say a line with `item` (worn.ts WEARS). */
  readonly gives?: WearId;
}

const A = 0, O = 1;
export const TALES: Readonly<Record<string, Tale>> = {
  furrow: FURROW_TALE,
  oath: OATH_TALE,
  bell: BELL_TALE,
  /** Goblins carry people off to a man at the old stones. They signed his book for their wages, and whoever is in it gets up again when he reads it out. */
  taking: {
    opens: 'calm-cart',
    ends: 'barrow',
    gives: 'page',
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
        first: [[{ by: A, text: 'That one by the well is my husband. We buried him in the spring.', secs: 4.4 }, { by: O, text: "A man read my brother's name out of a book, and the goblins took him away.", secs: 4.6 }]],
        tells: [{ stop: 'barrow', say: { by: A, text: "The man with the book is at the old stones, {way} of here. He's the one waking them.", secs: 5 } }],
      },
    },
    after: {
      barrow: { hands: { by: A, text: "I tore out the page with my name on it. You keep it. I don't want it in the house.", secs: 5, item: true } },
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
        first: [[{ by: A, text: 'They lay down. In the middle of the street, all of them at once.', secs: 4 }, { by: O, text: "The old man's back where he belongs. We've put a heavier stone on.", secs: 4.2 }]],
        tells: [],
        words: ["The old man's back where he belongs. We've put a heavier stone on.", "We'll bury them properly this time.", 'I still count them at night. It comes out right now.', 'Thank you. I mean it.'],
      },
    },
  },
  /** Goblins who help themselves to a whole land. Whatever people hide is found, because the cheerful man at the toll tells the gang where it is, until one of the three who lead it is beaten and he dares to stop. */
  chief: {
    opens: 'calm-gate',
    ends: 'camp',
    gives: 'cushion',
    others: { bridge: { who: { 8: ARCH.brute } }, village: { who: { 4: ARCH.beekeeper } }, potmakers: { who: { 0: ARCH.firepot } } },
    leads: {
      bridge: { n: 8, name: 'The Big One', health: 1.3, says: ["My bridge! You go under it!", 'Is that one mine as well?'] },
      village: { n: 4, name: 'Bees', health: 2.5, says: ["Nobody leaves the inn till I've had seconds."] },
      potmakers: { n: 0, name: 'Pots', health: 3, says: ["That's for not paying! You're next!", 'Mind the crate! MIND THE CRATE!'] },
    },
    over: ['bridge', 'village', 'brawl', 'overlook', 'callers', 'drill', 'ambush', 'patrol', 'carried'],
    packs: {
      cutters: { who: [0, 1], says: ["Hold that end. No, fold it. It's a tablecloth.", "We're leaving. We're only taking what's ours. And this."], runs: ['Take the tablecloth!'] },
      potmakers: { who: [1, 3], says: ["This is my goose. They're both my goose.", "No more breakfasts, they say. So that's that."], runs: ['Not the goose! Run, goose!'] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "They haven't come here yet. We've hidden everything.", secs: 3.8 }, { by: O, text: "Morten told us where. He's been so helpful.", secs: 3.4 }]],
        tells: [{ stop: 'village', say: { by: A, text: "They're down in the next village, {way} of here. They've moved in, near enough.", secs: 4.8 } }],
        words: ["It's in the well. I'm not telling you what's in the well.", 'Morten says under the hay is best. He was very particular about it.', "They take the hats, too. Who takes a hat?", "Somebody must be telling them. I can't think who."],
      },
      calm2: {
        first: [[{ by: A, text: "My cousin buried her spoons under a tree. They dug up that tree. Only that one.", secs: 4.8 }, { by: O, text: "It's as if they've got a list.", secs: 3 }]],
      },
    },
    turns: {
      on: ['bridge', 'village', 'potmakers'],
      told: {
        'calm-gate': {
          first: [[{ by: A, text: "You beat one of them? You did? Then listen, quickly.", secs: 3.6 }, { by: A, text: "It was me. I told them where people hid things. They said they'd leave me alone.", secs: 5 }, { by: A, text: "I've started telling them wrong. They think there's silver in the barn, {way:calm-barn} of here. There isn't.", secs: 5.4 }, { by: A, text: "See Marta there. She'll shout when you're ready for them.", secs: 3.8 }]],
          tells: [{ stop: 'camp', say: { by: A, text: "Their chief's in the camp, {way} of here. In somebody else's armchair.", secs: 4.2 } }],
          words: ["They think there's silver in the pond, too. They've been in it all morning.", "I wrote it all down. Whose it was. I'll take it back, every bit.", "Don't tell those two. They think I'm on my break."],
        },
        'calm-barn': {
          first: [[{ by: A, text: "Morten's told them there's silver in here. There's a ladder.", secs: 4 }, { by: A, text: 'Half the camp will come for it. So get ready, wherever you like.', secs: 4 }, { by: A, text: "Then come and stand by me, and I'll shout.", secs: 3.4 }]],
          words: ["Are you ready? Stay there and I'll shout.", "Off you go and get ready. I'll shout when you're back here by me.", "They come in a line, with their eyes on the door. They always do."],
        },
        calm: {
          first: [[{ by: A, text: "Somebody told us it was Morten. MORTEN! We've moved it.", secs: 4 }, { by: O, text: "All of it. Twice. I'm not sure we know where it is ourselves now.", secs: 4 }]],
          tells: [{ stop: 'camp', say: { by: A, text: 'Their camp is {way} of here. Follow the feathers.', secs: 3.8 } }],
          words: ["We've moved it.", "One of them ran past with my hat on. He looked worried.", "I've sharpened the pitchfork. I don't know what for. It just felt right."],
        },
        village: {
          first: [[{ by: A, text: 'Eleven breakfasts. Every day! And the big one liked my armchair, so they carried it out with him in it.', secs: 6 }, { by: O, text: "The one with the hat? That's my hat. They're my trousers too.", secs: 4 }]],
          tells: [{ stop: 'camp', say: { by: A, text: "That's where my chair is. It's in their camp, {way} of here. It's the good one.", secs: 4.6 } }],
          words: ["The guests are asking if they can come out now.", "They found the ham. It was inside the clock. How did they find the ham?", "Mind the hives. They forgot to take the hives.", "I'd give you breakfast, but there's been eleven today."],
        },
      },
    },
    done: { id: 'calm-barn', told: {
      first: [[{ by: A, text: "I've counted the ladder. It's still there.", secs: 3 }]], tells: [],
      words: ["They wiped their feet, some of them. Before the shouting.", "I'm thinking of telling people there's gold in the henhouse.", 'My back? Nothing wrong with my back.'],
    } },
    after: {
      'calm-barn': {
        first: [[{ by: A, text: "Nobody ever came for the silver. I'd swept and everything.", secs: 4 }]], tells: [],
        words: ["It's a perfectly good ladder, mind.", "I had a whole shout ready."],
      },
      calm: {
        first: [[{ by: A, text: "They're leaving! The whole lot of them. One of them held the door for me.", secs: 4.4 }, { by: O, text: "Now we've got it all back, we've to remember whose is whose.", secs: 4 }]],
        tells: [],
        words: ["There's a goblin on Morten's gate now. He's very good. He's never asleep.", "Morten's been round. Five times. It's a lot of spoons.", "I've got somebody's left boot. Is it yours?", "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: "Goblins went by this morning. One had a goose under each arm.", secs: 4 }, { by: O, text: "They didn't stop. They didn't even look at the hats.", secs: 3.6 }]],
        tells: [],
      },
      village: {
        first: [[{ by: A, text: "Sit down, sit down. Not there. That one's broken.", secs: 3.6 }, { by: O, text: "That was the good armchair. It's in four pieces. We're not to say a word against it.", secs: 5 }, { by: O, text: "Morten's {way:calm-back} of here, going from door to door. He's giving it all back.", secs: 4.6 }]],
        tells: [],
        hands: { by: A, text: "The cushion's still good. You have it. You've earned a sit down.", secs: 3.8, item: true },
        words: ["One breakfast. I made one breakfast, and somebody paid for it.", "I've got my trousers back. I'm not sure I want them.", "The bees have stayed. We're having honey."],
      },
    },
  },
  /** One night a year the town puts its lamps out, and the animals walk through behind a white stag. This year it was market day. Somebody shot the stag, the mayor hung its antlers over the inn door, and it got up again and took everybody's shadow. Goblins robbed the inn the same night, and their shaman wears the antlers now. */
  lamps: {
    opens: 'calm-signe',
    ends: 'oldstones',
    gives: 'oil',
    hours: [[0, HOUR.clear], [0.28, HOUR.clear + 0.45], [0.4, HOUR.sunset], [0.5, HOUR.dusk], [0.58, HOUR.late], [1, HOUR.late]],
    others: {},
    leads: { camp: { n: 4, name: 'The shaman', health: 1.6, says: ["They're mine! They were on a wall! Nobody was using them!", "Mind the antlers! MIND THE ANTLERS!"] } },
    over: ['town', 'camp', 'village', 'overlook', 'callers', 'crossfire', 'bridge', 'brawl', 'ambush', 'carried'],
    packs: {
      cutters: { who: [0, 1], says: ["Look! It does what I do! Look at its little arms!", "We're going home. It gets dark here."], runs: ['Come on! Both of us! All four of us!'] },
      toll: { who: [0, 1], says: ["No toll. We've packed the box.", "I've got mine back. His came back too long."], runs: ['Keep the gate!'] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "My cousin came over from the town, and he gets colder every day.", secs: 4 }, { by: O, text: "Look at the floor behind him, I said to her. There's nothing there.", secs: 4 }]],
        tells: [{ stop: 'town', say: { by: A, text: "It's the lamps they talk about there, {way} of here. As if it was the lamps.", secs: 4.6 } }, { stop: 'oldstones', say: { by: A, text: "Something runs round the old stones at night, {way} of here. You can hear it.", secs: 4.8 } }],
        words: ["He sits by the fire all day. It doesn't help.", "They all go in at dusk, over in the town. We go in when we're hungry.", "Mind the beans. They're just coming up."],
      },
    },
    turns: {
      on: ['camp'],
      told: {
        'calm-signe': {
          first: [[{ by: A, text: "You've got them off that goblin? The antlers? Then don't take them to town. He'll only hang them up again.", secs: 5.4 }]],
          tells: [{ stop: 'oldstones', say: { by: A, text: "It runs at the old stones, {way} of here. After dark. It'll want them back.", secs: 5 } }],
          words: ["Not in the daytime. There's nothing there in the daytime, only stones.", "Per says it can't be touched. It goes through you like cold air. But it goes round the stones."],
        },
        'calm-town': {
          first: [[{ by: A, text: "Those go over the inn door! They were very much admired!", secs: 3.8 }, { by: O, text: "They go back where they came from, Halvard. Before we're all as cold as he is.", secs: 4.4 }]],
          tells: [{ stop: 'oldstones', say: { by: O, text: "The old stones, {way} of here. Wait till it's dark. That's when it runs.", secs: 4.8 } }],
          words: ["It was a very good spot for them. Over the door.", "I threw a lantern at it. Straight through. But it won't run through a stone.", "If it's not dark yet, make a fire somewhere and don't go to bed.", "I dig holes. This one's not my kind of trouble."],
        },
        'calm-inn': { words: ["You've got them? Don't bring them in here!", "The hooks stay empty. I've decided."] },
        calm: {
          first: [[{ by: A, text: "Is it true you've got its antlers? Can I touch them? No. No, I don't want to.", secs: 4.6 }]],
          tells: [{ stop: 'oldstones', say: { by: A, text: "It's at the old stones every night, {way} of here. Going round and round.", secs: 4.6 } }],
        },
      },
    },
    after: {
      'calm-inn': { words: ['The hooks are for coats now.', "I've got mine back. It's bigger than I remember."] },
      calm: {
        first: [[{ by: A, text: "My cousin's gone home. He waved, and so did the other one.", secs: 4 }, { by: O, text: "The one on the floor, she means. It's back.", secs: 3.4 }]],
        tells: [],
        words: ["He waved, and so did the other one.", "The deer ran when I came out this morning. Like deer.", "Mind the beans. They're just coming up."],
      },
    },
  },
  /** A captain made up a goblin army in his letters, so that the city would let him keep his eleven soldiers. Goblins robbed the post, one of them can read, and they are doing as the letter says: it is the army that wins. Whoever the party beats along the roads is missing from it (war.ts). */
  war: {
    opens: 'calm-tormod',
    ends: 'fort',
    gives: 'boots',
    // (two bolt carts where the road climbs, a drill on a frozen tarn, and soldiers held on the bridge from both ends)
    others: {
      overlook: { who: { 0: ARCH.boltcart, 1: ARCH.boltcart } },
      // (a row of shields on the ice, the big one behind it and an archer on the shore)
      drill: { who: { 0: ARCH.shieldbearer, 1: ARCH.shieldbearer, 2: ARCH.shieldbearer, 3: ARCH.shieldbearer } },
      bridge: { who: {}, with: [0, 1, 2, 3].map((k) => [`bridge-held-${k}`, ARCH.soldier] as const) },
    },
    leads: {
      drill: { n: 5, name: 'The big one', health: 1.2, says: ["It says left foot first! Which one's left?", "That's not in the letter! You're not in the letter!"] },
    },
    over: ['drill', 'straw', 'waterhole', 'overlook', 'patrol', 'village', 'callers', 'bridge', 'crossfire', 'ambush'],
    packs: {
      potmakers: { who: [1, 3], says: ["Do you want a pot? We've a hundred. Nobody dares carry them.", "Careful. CAREFUL. They're all full."], runs: ["You carry them, then!"] },
      cutters: { who: [0, 1], says: ["That was for the wagon. There's no wagon.", 'Is it twice a day at home too?'], runs: ["It didn't say anything about this!"] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "They went by here in a row. Goblins! In a row!", secs: 3.6 }, { by: O, text: "And shouting 'Borghild'. That's the captain's aunt. She lives just there.", secs: 4.4 }]],
        tells: [{ stop: 'fort', say: { by: A, text: "They all go to the fort, {way} of here. There's hardly anybody in it.", secs: 4.4 } }],
        words: ["They had a list. They ticked us off it.", "One of them asked me what 'nigh' means.", "Eleven soldiers, and one of those is the cook.", "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: "They asked the way to the fort. Very politely. Then they asked what day it was.", secs: 4.8 }, { by: O, text: "It's Friday.", secs: 2 }]],
      },
      village: {
        first: [[{ by: A, text: "They eat twice a day, because a letter says so. That was our winter.", secs: 4.8 }, { by: O, text: "'The horde ate its fill, morning and night.' He read it out to us. While they did it.", secs: 5 }]],
        tells: [{ stop: 'fort', say: { by: A, text: "The rest of it went to the fort, {way} of here. On sledges.", secs: 4.2 } }],
        words: ["They laid the table. They'd never seen a table.", "He read it out to us, and then he said sorry.", "They wiped the plates. With the tablecloth, but they wiped them.", "You can sleep here tonight, if you want."],
      },
    },
    turns: {
      on: ['drill', 'straw', 'waterhole', 'patrol', 'potmakers', 'overlook', 'crossfire', 'callers', 'bridge', 'village', 'cutters'],
      told: {
        'calm-eskil': {
          first: [[{ by: A, text: "I count them every evening. There's fewer today. Is that you?", secs: 4.2 }, { by: A, text: "I made them up, you see. For the city. And they read it, and they're doing all of it, down to the wagon.", secs: 5.8 }, { by: A, text: 'It says the fort falls on Friday. I never wrote what time. They keep asking.', secs: 4.8 }]],
        },
        calm: {
          first: [[{ by: A, text: "Some of them came back this way. Not in a row.", secs: 3.6 }, { by: O, text: "One said it wasn't in the letter, what you did.", secs: 3.6 }]],
        },
      },
    },
    after: {
      'calm-eskil': {
        first: [[{ by: A, text: "I've written that we won. That one's true.", secs: 3.6 }, { by: A, text: "The city's written back, too. 'Yours is the only fort that still writes.' There are five more along that road.", secs: 6 }]],
        tells: [], words: ["Four hundred? My sergeant counted ninety. And the straw.", "He asked me if I'd write to him.", "The gate? Leave it open. It's nice to have it open.", "I've a new letter to write. I'm going to put in only what's there."],
      },
      calm: {
        first: [[{ by: A, text: "They've gone home! They went by this morning, all anyhow.", secs: 4 }, { by: O, text: "One of them said good morning to Borghild. By name.", secs: 3.6 }]],
        tells: [], words: ["She says he had to call him something.", "Somebody's left a ladle.", "It's Saturday. I've never been so glad of a Saturday.", "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: "Goblins went by. They asked if it was twice a day here too.", secs: 4 }, { by: O, text: "Eating, they meant. I said it depends.", secs: 3.2 }]],
        tells: [],
      },
      village: {
        first: [[{ by: A, text: "They left the sacks. We'll manage till spring.", secs: 3.6 }, { by: O, text: "And a note. 'Sorry about the winter.' It's spelled wrong.", secs: 4.2 }]],
        tells: [], words: ["They left the sacks. We'll manage till spring.", "We've kept the note. It's over the door.", "Once a day is plenty."],
      },
    },
  },
  /** A wizard was left alone at his post, took the three crystals that had formed in its power sources, and teaches goblins to cast with splinters of them. For every lesson he saws another slice off the one that holds the hill up. Whichever class the party closes, he loses (lessons.ts, class-land.ts). */
  class: {
    opens: 'calm-solfrid',
    ends: 'mine',
    gives: 'rod',
    others: {
      // (three brutes with tree trunks, who wait for the course for large hands)
      camp: { who: { 2: ARCH.brute, 3: ARCH.swarmer, 4: ARCH.brute, 5: ARCH.swarmer, 6: ARCH.brute, 7: ARCH.swarmer } },
      // (fee collectors, behind a wheel)
      toll: { who: { 1: ARCH.wheeler, 2: ARCH.swarmer, 4: ARCH.swarmer } },
      // (his own door, barricaded in case the academy comes after all)
      overlook: { who: { 0: ARCH.boltcart, 1: ARCH.firepot } },
    },
    leads: {
      toll: { n: 1, name: 'The bursar', health: 1.2, says: ["Fees, please! One kettle for Water. Two for Cold!", "They haven't paid! Late fee! LATE FEE!"] },
      village: { n: 2, name: 'The one with the list', health: 1, says: ["Copper only! Leave the tin!", "She's sitting on one! I can see the handle!"] },
      camp: { n: 2, name: 'The first in line', health: 1, says: ["One at a time! He said one at a time!", "It's my turn! Watch my grip!"] },
      callers: { n: 0, name: 'The shaman', health: 1.2, says: ["You're not having these two as well!", 'I taught them everything! He gave them BOOKS!'] },
      cliff: { n: 3, name: 'The one with the books', health: 1, says: ["Stop shooting! You'd have passed if you'd read it!", "That's the bell. Mind your heads."] },
    },
    over: ['cliff', 'village', 'overlook', 'ambush'],
    packs: {
      waterclass: { who: [0, 1, 2], says: ["School's over. We're only fetching our desks.", "Do we still get a diploma?"], runs: ['He can keep the books!'] },
      coldclass: { who: [0, 1, 2], says: ["Ours has gone out. Has yours gone out?", "I'd got to page nine."], runs: ["I didn't do the homework anyway!"] },
      camp: { who: [2, 4], says: ['He made me carry his ink.', "I never got to hold one. I'd have been careful."], runs: ['I was only on the waiting list!'] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "The wizard came and took our power source away to mend. He's a nice man. Very tidy.", secs: 5 }, { by: O, text: 'That was in April.', secs: 2 }]],
        tells: [{ stop: 'mine', say: { by: A, text: "If it's goblins, ask him. He lives up by the mine, {way} of here. He'll know what to do.", secs: 5 } }],
        words: ['They go by in the evenings. With satchels.', "One of them held the gate for me.", "He wrote to the academy, you know. All winter.", "There's a bell. You get used to it."],
      },
      calm2: {
        first: [[{ by: A, text: "A goblin gave me a receipt for my own saucepan.", secs: 3.6 }, { by: O, text: "It had a stamp on it.", secs: 2 }]],
      },
      village: {
        first: [[{ by: A, text: "I've one pan left, and I was sitting on it!", secs: 3.6 }, { by: O, text: "It's the copper they want. He takes it for fees, whoever he is.", secs: 4 }]],
        tells: [{ stop: 'mine', say: { by: A, text: "Ask the academy's wizard. He's up by the mine, {way} of here. He'll be furious.", secs: 4.8 } }],
        words: ["Buns. Mind the pan, it's warm.", 'I bake one bun at a time now.', "They queued. I'll say that for them.", 'You can sleep here tonight, if you want.'],
      },
    },
    after: {
      'calm-poles': {
        first: [[{ by: A, text: "Listen.", secs: 1.8 }, { by: A, text: "It's stopped.", secs: 2.4 }]],
        tells: [], words: ["Nobody's hammering. I keep waiting for it.", "I'm leaving the poles. I like the poles.", "Olav's house is in the lane. He says it's nearer the well."],
      },
      waterclass: { words: ["Listen to that. She's turning.", "He might have said. That's all. He might have said.", 'I could have shown them how a mill works.'], tells: [] },
      coldclass: { tells: [] },
      calm: {
        first: [[{ by: A, text: "It was HIM? He mended my roof!", secs: 3 }, { by: O, text: "Eleven letters, and nobody came. I'm not saying it's right.", secs: 4 }]],
        tells: [], words: ["We should have had him over. For supper. Once.", 'They went by with their books. Not in step.', "It's very quiet without the bell."],
      },
      village: { tells: [], words: ["Buns. Mind the pan, it's warm.", 'One of the small ones came back and paid.'] },
    },
  },
  /** Goblins carry everybody's beds down into a lake: their chief lets the houses of a drowned village to robbers, behind walls of water that three brass arms hold open. */
  lake: {
    opens: 'calm-liv',
    ends: 'lake',
    // (a brute among those at the doors, who can't have the big bed)
    others: { village: { who: { 4: ARCH.brute, 5: ARCH.shieldbearer } } },
    leads: { bedbearers: { n: 0, name: 'The goblin at the headboard', health: 1.1, says: ["Mind the legs! There's a deposit on this!", "It goes by the window. He SAID there's a window!"] }, oldden: { n: 1, name: 'The goblin on the bed', health: 1.1, says: ["This was a dry den! Forty years dry!", "He took the arms! Let him sink!"] }, lakeknoll: { n: 1, name: 'The goblin at the knoll', health: 1.2, says: ["This is OUR hill! Get your own hill!", "One at a time on the ramp! One at a time!"] }, lakepike: { n: 1, name: 'The archer by the water', health: 1, says: ["Don't stand still! It likes that!", 'It had Uncle Brok! Boots and all!'] }, lakestreet: { n: 0, name: 'The highwayman', health: 1.1, says: ["You there! It's a private street!", "We paid a deposit. In advance! To a goblin!"] }, lakeyard: { n: 3, name: 'The goblin at the yard', health: 1.2, says: ['No viewings today!', "It's let! It's all let!"] } },
    over: ['bedbearers', 'oldden', 'lakeknoll', 'lakepike', 'lakestreet', 'lakeyard', 'village', 'carried', 'overlook', 'callers', 'crossfire', 'bridge', 'brawl', 'ambush'],
    packs: {
      cutters: { who: [0, 1], says: ['This was for shelves. He said there would be shelves.', "Is it dry down there now? Dry dry?"], runs: ['He had my deposit!'] },
      potmakers: { who: [1, 3], says: ["We'd paid for the corner house. With the balcony.", "Everything I ever stole, that was. For a deposit."], runs: ['He had my deposit!', 'Keep the pots!'] },
    },
    before: {
      calm: {
        first: [[{ by: A, text: "They took my bed. Four goblins, and they said 'mind the doorframe' to each other.", secs: 5 }, { by: O, text: "I sleep on the table. It's not a bad table.", secs: 3.4 }]],
        tells: [{ stop: 'lake', say: { by: A, text: 'They carry them all down to the lake, {way} of here. INTO the lake.', secs: 4.6 } }],
        words: ['We used to live down there, my grandmother says. Under all that.', 'Reidar says the arms were stolen. He never greased them, more like.', 'You can hear the bell some nights. Under the water.', "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: 'A goblin asked me if this was a quiet street. He wrote it down.', secs: 4.2 }, { by: O, text: "He asked what we pay. I said it's ours. He didn't know the word.", secs: 4.4 }]],
        tells: [{ stop: 'lake', say: { by: A, text: 'Then they all went off to the lake, {way} of here.', secs: 3.8 } }],
      },
      village: {
        first: [[{ by: A, text: 'They measured my bed. Then they came back with six to carry it.', secs: 4.4 }, { by: O, text: 'They choose by size. The big one lay down in all of them first.', secs: 4.2 }]],
        tells: [{ stop: 'lake', say: { by: A, text: "It's all gone down into the lake, {way} of here. There's a road into it now, straight through the water.", secs: 5.6 } }],
        words: ["We're from down there, our lot. The bell rang and everybody got out.", "They had Leif too. He mends stoves. They said theirs smokes.", "Reidar went down to look. At his age.", "They left the pillows. Who takes a bed and leaves the pillows?"],
      },
    },
    after: {
      calm: {
        first: [[{ by: A, text: 'The lake has gone! You can see the church from the hill. All of it.', secs: 4.2 }, { by: O, text: "And our bed's in the street. With a number on it.", secs: 3.6 }]],
        tells: [], words: ["We're going down with a broom tomorrow.", 'My cousin says the corner house was ours. It never was.', 'Best soil for miles, they always said. Now we shall see.', "Mind the beans. They're just coming up."],
      },
      calm2: {
        first: [[{ by: A, text: 'Goblins went by with a wardrobe. Two of them were inside it.', secs: 4 }, { by: O, text: 'They asked if we knew of anything to let.', secs: 3.2 }]],
        tells: [],
      },
      village: {
        first: [[{ by: A, text: "I've got my bed back. There was a goblin in it. He'd made it, after.", secs: 4.6 }, { by: O, text: "Oddny's gone down with a cake. She won't say who it's for.", secs: 4 }]],
        tells: [], words: ["They'd put up curtains. Ours, but still.", 'Everybody wants the house by the church now.', "You can sleep here tonight. We've got beds."],
      },
    },
  },
  /** People think that the sun is going out, and that they have found the spare: an old Fire well that somebody buried because it burned too hot. They are kind about it, and frightened. The party puts the lid back on; it gets dark, and in the morning the sun comes up all by itself (sun-land.ts). */
  cult: {
    opens: 'calm-arvid',
    ends: 'pit',
    gives: 'mirror',
    hours: [[0, HOUR.clear], [0.3, HOUR.clear + 0.5], [0.55, HOUR.sunset], [0.8, HOUR.dusk - 0.2], [1, HOUR.dusk - 0.2]],
    others: {},
    leads: {
      pickets: { n: 0, name: 'A cultist', health: 1, says: ["You're not going to help? Then… then you're against the sun!", "They wouldn't take the spade!"] },
      haulers: { n: 2, name: 'The one with the list', health: 1.2, says: ["Careful with the mirror! That's the last one!", 'Not the mirror! NOT THE MIRROR!'] },
      procession: { n: 0, name: 'The one in front', health: 1.2, says: ["Sing up! It has to hear us!", "Keep singing! Louder! And hit them!"] },
      circle: { n: 3, name: 'The one in the middle', health: 1.2, says: ["Don't break the circle! We've only just got it round!", "You broke the circle."] },
      taken: { n: 3, name: 'The one with the bell', health: 1.2, says: ["Is it still there? Has anybody looked?", "They've come to put it out! Ring the bell!"] },
    },
    over: ['taken', 'pickets', 'haulers', 'procession', 'circle'],
    packs: {},
    before: {
      calm: {
        first: [[{ by: A, text: "It doesn't get properly dark over there any more. The hens lay at midnight.", secs: 4.6 }, { by: O, text: "Some people came by about the sun. Very friendly. They left a leaflet.", secs: 4.2 }]],
        tells: [{ stop: 'pit', say: { by: A, text: "It's the light in the woods, {way} of here. It never goes out.", secs: 4.2 } }],
        words: ["I've hung a blanket over the window. And a blanket over the blanket.", "The cock doesn't know what to do with himself.", "They asked if I had a spade. I said I need my spade.", "Mind the beans. They've come up twice."],
      },
      calm2: {
        first: [[{ by: A, text: "Half the street has gone up there with spades. They looked so happy.", secs: 4.4 }, { by: O, text: "They said they'd save everybody. I said, from what?", secs: 3.6 }]],
      },
      taken: {
        hush: ['They wake us every hour, to check that it\'s still there. The sun!', "I'm so tired. Is it Tuesday?", '', "Pretend you're looking up. They like it when you look up."],
        first: [[{ by: A, text: "They woke us every hour, to check that it was still there. The sun!", secs: 4.4 }, { by: O, text: 'It always was.', secs: 2 }]],
        tells: [{ stop: 'pit', say: { by: A, text: "They're all up at the pit, {way} of here. They mean well. That's what's so awful.", secs: 5 } }],
        words: ["I'm going to sleep until Thursday.", "If you see one of their banners, I'll have it for a curtain.", "They cried when we said no. So we said yes.", 'My brother went with them. He wanted to help.'],
      },
    },
    after: {
      calm: {
        first: [[{ by: A, text: "The hens are cross. I've slept.", secs: 3 }, { by: O, text: "It's dark! Look at it! You can't see a thing!", secs: 3.6 }]],
        tells: [], words: ["The hens are cross. I've slept.", "I've taken both the blankets down.", "Somebody's come back for his spade. Without the hood.", "Mind the beans. They've come up twice."],
      },
      calm2: {
        first: [[{ by: A, text: "They're coming home by the back roads. Nobody's said anything. We've put the soup on.", secs: 5 }, { by: O, text: "One of them asked if we'd kept his job.", secs: 3.4 }]],
        tells: [],
      },
      taken: {
        asleep: [1, 2, 3, 4, 5, 6, 7],
        first: [[{ by: A, text: "Shh. They've all gone off. It's the first real dark in three weeks.", secs: 4.4 }]],
        tells: [], words: ['Shh.', "I'm keeping watch, so nobody wakes them.", "No, no. Walk on the grass."],
      },
    },
    done: { id: 'calm-hill', told: {
      first: [[{ by: A, text: 'It came back! All by itself!', secs: 3.4 }, { by: O, text: "It does that, I think. I think it's always done that.", secs: 4 }, { by: A, text: "Then I owe a great many people a spade.", secs: 3.6 }]], tells: [],
      words: ['All by itself!', "I'm going to look at it every morning. Just to be polite.", "Who wrote that letter, then? Somebody knew it was there."],
    } },
  },
};
