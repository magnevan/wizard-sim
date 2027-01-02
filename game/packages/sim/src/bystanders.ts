/**
 * The people of a place that somebody else has taken (trip.ts): a village's, caught in its square, and the cult's captives. They are
 * there while it lasts, crouching or tied, and no part of the fight. When it is over they get up; the two nearest the party come
 * and say what this was, one pointing the way to whatever else troubles the land, and give what they have; the rest wave, and go
 * about their day: at work, standing about in pairs talking, on their way from one to the other. Captives go home down the road.
 *
 * A CROWD is data. Everything said and done lives in w.folk.crowd and runs inside step(). why: design/2026-12-27-a-village-that-goes-on
 */
import { FURROW_CROWDS } from './furrow-tale';
import { BRIDE, OATH_CROWDS, WON_BITS } from './oath-tale';
import { BELL_CROWDS } from './bell-tale';
import { ARCH, ARCHETYPES, standsBy } from './archetypes';
import { barnBeaten } from './barn';
import { sunRages, sunRose } from './sun';
import { carterDoes, carterOut, carterSays, carterWalks } from './carter-state';
import { BODY, T } from './config';
import type { Kept } from './deeds';
import { turnToward } from './enemies';
import { churchOpens, landlordOver, lordBeaten } from './landlord';
import { FOLK_DOES, faceTo, marker, nearest, pointTo, plainCause, plainOver, taleEnded, taleOf, taleStage, trouble, wayTo, type FolkLine, type Road, type Saying } from './folk';
import { len } from './geom';
import { isDark } from './day';
import type { Post } from './mode';
import { clearWay, steer, steerRound } from './nav';
import { leadersBeaten, NEIGHBOURS } from './neighbours';
import { packGive, packTake } from './pack';
import type { RoomDef } from './room';
import { HAUL_PHASE, haulPhase } from './carried';
import { justGaveUp } from './sledge';
import { spawnAlly } from './spawn';
import { deerNow } from './stag';
import { walkHush, walking } from './stag-walk';
import { STOPS, STOP_MET, STOP_PHASE, STOP_SLOTS, castFor, dealt } from './trip-stops';
import { GOT_AWAY, STOP_WORDS } from './stop-words';
import { atan2Turns } from './trig';
import { workAdd } from './work';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';
import { giveStory } from './story-gift';

const D = FOLK_DOES;
export const BYSTANDERS = {
  /** People to a crowd at most, and u between their spots. */
  most: 8, spread: 1.6,
  /** s it takes to get up from crouching, and from sitting tied. */
  up: 1.3, untied: 3.9,
  /** u from a wizard that the two who speak stop, and the second's step to the side, and how much more of it when that is up or down the picture, where one would stand in front of the other; u at which one of them is near enough to be the one, and s before those two have given up on being heard. */
  near: 2.5, beside: 1.7, deeper: 0.9, speaks: 30, tires: 9,
  /** u from the one who speaks that a line begins, and that it is read at; s between two. */
  begins: 12, reads: 22, gap: 0.35, hands: 1.7,
  /** u at which they speak to a wizard with something between the two, such as the post of a gate; and those who stay where they stand, who don't have to come up to anybody. */
  across: 6, stood: 12,
  /** Shares of their run: up to you, and about their day. */
  comes: 0.6, pace: 0.38,
  /** Turns per s they turn, and u at which they go round a wizard. */
  turns: 1.2, gives: 1.3,
  /** u and s of the wave you get from those who don't speak. */
  waves: 14, waved: 2.8,
  /** u at which one stops for a wizard, s they stay so, s before the same one has a word again. */
  stops: 2.6, stays: 5, word: 25,
  /** u at which one who is up over everybody has that word with a wizard on the road. */
  calls: 7,
  /** u from one who sits tied that they whisper to a wizard, s after they came that close, and s the line stays. */
  hush: 6, hushes: 0.4, hushed: 4.5,
  /** s to walk down an aisle and stand at the end of it. */
  aisle: 11,
  /** u from an aisle's middle, and past its ends, that nobody else stands. */
  clear: 4.4,
  /** s at a job, and s of talk between two. */
  works: 12, chats: 11,
  /** u from a spot to its basket, and from a basket to whoever bends over it. */
  basket: [1.15, -0.25], bends: 1,
  /** u of an enemy that has them crouch again, s of quiet before they get up. */
  close: 11, quiet: 4,
  /** u from every wizard at which somebody can come or go without being seen. */
  unseen: 34,
  /** u from the middle with a wizard in it that the place goes on at all. */
  awake: 72,
} as const;
const B = BYSTANDERS;

export interface Crowd {
  /** The stop; the places (its `out` markers in turn, spots()) of those who are out while it lasts; `tied`: how they sit. */
  readonly id: string; readonly caught: readonly number[]; readonly tied?: readonly number[];
  /** They don't live here: they go down the road once they have said what there is to say. */
  readonly leaves?: boolean;
  /** Nobody ever took the place: they go about their day from the start, and say what they have to say when the party first comes. */
  readonly calm?: boolean;
  /** They keep to their own spots, looking out over the road: no work, and no walks to one another. */
  readonly stays?: boolean;
  /** What the first of them hands over before the gift (land-tales.ts Told). */
  readonly hands?: Saying;
  /** They lie asleep there. */
  readonly sleeps?: boolean;
  /** A village of a story where the leaders fall one after another: more of them have a pitchfork each time (neighbours.ts). */
  readonly forks?: boolean;
  /** Who they are (TRIP_FOLK) and what they are called, by place, where the story has settled it; the first one speaks first. */
  readonly cast?: readonly number[]; readonly names?: readonly string[];
  /** They keep to the very spot, also with the party there: who has no walk of their own. */
  readonly rooted?: boolean;
  /** The markers `-0` and `-1` that they walk to and fro between, side by side, for as long as nobody stops them. */
  readonly aisle?: string;
  /** They come though somebody is looking: with their cart, or out from behind what fell just then. */
  readonly there?: boolean;
  /** u from the first of their places to the door that they come out of, whoever is looking, once it opens (landlord.ts churchOpens). */
  readonly door?: readonly [number, number];
  /** Those who have sat down to sleep, by place (land-tales.ts Told). */
  readonly asleep?: readonly number[];
  /** They sit on the ground, as long as there is nothing to get up for. */
  readonly seated?: boolean;
  /** Which way they look when they have nobody to look at, turns. */
  readonly faces?: number;
  /** Nothing but the last fight itself quiets them (Ragna stands among the cult), and they look on where others crouch. */
  readonly bold?: boolean;
  /** They are up over whatever stands between them and a wizard, and call down past it. */
  readonly high?: boolean;
  /** Only there until the land's story has ended (land-tales.ts), or only from then on; or by day until then, and after it at any hour if `also`; or as carter.ts has it. */
  readonly when?: 'before' | 'after' | 'day' | 'carter';
  readonly also?: boolean;
  /** The number of the one who is only here if the goblins got away with whoever lay on their sledge (carried.ts). */
  readonly brought?: number;
  /** What each of those who sit there says under their breath to a wizard who comes close while it still lasts, by place. */
  readonly hush?: readonly string[];
  /** Those of them who say it only once, by place; the others again whenever somebody comes back. */
  readonly once?: readonly number[];
  /** What the two say, dealt by the land: `by` 0 is the one who came first. */
  readonly first: readonly (readonly Saying[])[];
  readonly tells: readonly { readonly stop: string; readonly say: Saying }[];
  readonly else?: Saying;
  readonly gift: readonly Saying[];
  /** In passing, to whoever stops beside one of them; `glad`: the ones that suit a laughing face. */
  readonly words: readonly string[]; readonly glad?: readonly number[];
}
const A = 0, O = 1;
/** Who people are drawn as (client TRIP_FOLK), by what suits them: `grave`: fit to be caught, and to tell of it; `glad`: painted laughing, so never either; `idle`: no work, crouch or wave of their own; `sits`: sit well tied up, and `beside`: whoever is taken along with those; `couple`: at home in the lonely house; `child`; `goblins`: only where a story has them, and they only stand about. */
export const FOLK = { grave: [0, 1, 2, 5, 8, 9], glad: [6, 7, 10], idle: [3, 4], sits: [0, 1, 8], beside: [2, 5, 9], couple: [0, 1], child: 10, goblins: [15, 16] } as const;
/** Ragna's, Arvid's, and the high priest's without mask and hood. */
export const RAGNA = 20, ARVID = 21, SUN_PRIEST = 22;
/** Captain Eskil's number in TRIP_FOLK. */
export const ESKIL = 18;
/** Tormod's: the farmhand without his boots (client TRIP_FOLK). */
const TORMOD = 19;
/** Vidar's (class.ts), who stands outside his hut. */
export const VIDAR_FOLK = 23;
const CHILD_SAYS = ['Is that a real staff?', "This is my helmet. It's a good one.", 'I was under the bed the whole time.'] as const;
const VILLAGE_ELSE: Saying = { by: A, text: "If you're going {way}, look out for {place}.", secs: 4, does: D.points };
const CALM: Omit<Crowd, 'id'> = {
  caught: [], calm: true,
  first: [
    [{ by: A, text: 'Wizards! Are you staying, or going through?', secs: 3 }, { by: O, text: "We're all right here. It's down the road that it isn't.", secs: 3.8 }],
    [{ by: A, text: 'You came by the road? And nobody stopped you?', secs: 3.2 }, { by: O, text: 'It used to be a busy road, that.', secs: 2.8 }],
  ],
  tells: [
    { stop: 'town', say: { by: A, text: "The town's lamps went out, {way} of here. Nobody trades with us since.", secs: 4.8, does: D.points } },
    // (before the old stones: where the land has both, the trouble comes from here. why: code/2026-12-28-a-lands-story-as-data)
    { stop: 'dig', say: { by: A, text: "They're digging {way} of here, day and night. Whoever goes to look stays there.", secs: 5, does: D.points } },
    { stop: 'barrow', say: { by: A, text: "There's a light at the old stones at night, {way} of here. We don't bury people there any more.", secs: 5.4, does: D.points } },
    { stop: 'camp', say: { by: A, text: "The goblins have a camp {way} of here. That's where it all comes from.", secs: 4.6, does: D.points } },
  ],
  else: VILLAGE_ELSE,
  gift: [{ by: O, text: "Take something along. It's a long way.", secs: 3, does: D.gives, gives: [['provisions', 1]] }],
  words: ["We've had no trouble here. Touch wood.", 'My sister lives down the road. I haven\'t heard from her.', "Mind the beans. They're just coming up.", 'If you see a brown cow, she\'s ours.'], glad: [2, 3],
};
export const CROWDS: readonly Crowd[] = [
  { id: 'calm', forks: true, ...CALM }, { id: 'calm2', forks: true, ...CALM },
  {
    id: 'village', forks: true, caught: [0, 1, 3],
    hush: ["Get down! They're all over the place.", "It isn't over. I can still hear them.", '', "Don't stand there! They haven't gone."],
    first: [
      [{ by: A, text: 'Are there more of them? No? Then get up, everybody!', secs: 3.4 }, { by: O, text: 'They wanted the grain. All of it.', secs: 3 }],
      [{ by: A, text: "They came in with the drum going, as if they'd bought the place.", secs: 3.8 }, { by: O, text: 'My cellar door is gone. They took the door!', secs: 3.2 }],
    ],
    tells: [
      { stop: 'camp', say: { by: A, text: 'They have a camp {way} of here. That was half of them.', secs: 4.4, does: D.points } },
      { stop: 'toll', say: { by: A, text: "There's more at the gate they built, {way} of here. Nobody gets past it.", secs: 4.6, does: D.points } },
    ],
    else: VILLAGE_ELSE,
    gift: [{ by: O, text: 'We got the bread in before they did. Here.', secs: 3.2, does: D.gives, gives: [['provisions', 2], ['coin', 6]] }],
    words: ["The well's still ours. Drink if you like.", "I'm counting the hens. It isn't good.", 'You can sleep here tonight, if you want.', "I'd shake your hand, but look at mine."], glad: [0, 2],
  },
  {
    id: 'besieged', caught: [0, 1, 3],
    first: [
      [{ by: A, text: 'Is he dead? The one with the shovel?', secs: 3 }, { by: O, text: 'I knew some of them. I kept my eyes shut.', secs: 3.4 }],
      [{ by: A, text: 'They just stopped. All at once.', secs: 2.8 }, { by: O, text: "He called them by name. That's how he did it.", secs: 3.4 }],
    ],
    tells: [
      { stop: 'barrow', say: { by: A, text: "There's another at the old stones, {way} of here.", secs: 4, does: D.points } },
      { stop: 'hut', say: { by: A, text: 'A few went off {way}. There are people in a hut out there!', secs: 4.2, does: D.points } },
    ],
    else: VILLAGE_ELSE,
    gift: [{ by: O, text: 'This is from all of us.', secs: 2.6, does: D.gives, gives: [['coin', 10], ['provisions', 1]] }],
    words: ["We'll bury them properly this time.", 'I keep listening for them.', "Leave the lamps lit, that's what I say.", 'Thank you. I mean it.'], glad: [3],
  },
  {
    id: 'taken', caught: [0, 1, 3],
    first: [
      [{ by: A, text: 'They made us sing. Every morning, before it was light.', secs: 3.6 }, { by: O, text: "I won't miss it.", secs: 2 }],
      [{ by: A, text: "They said the sun had picked our village. It's a village!", secs: 3.8 }, { by: O, text: 'Half of us were to go and dig for them today.', secs: 3.2 }],
    ],
    tells: [
      { stop: 'dig', say: { by: A, text: "They're digging something up, {way} of here. That's what they want us for.", secs: 4.8, does: D.points } },
      { stop: 'captives', say: { by: A, text: 'They took some of ours {way}, with a cart. Please.', secs: 4, does: D.points } },
      { stop: 'haulers', say: { by: A, text: 'They have a wagon of stone going up the road, {way} of here.', secs: 4.2, does: D.points } },
    ],
    else: VILLAGE_ELSE,
    gift: [{ by: O, text: 'They left their collection. I think you should have it.', secs: 3.6, does: D.gives, gives: [['coin', 14]] }],
    words: ["I'm going to sleep until noon.", "If you see one of their banners, I'll have it for a tablecloth.", "It's quiet, isn't it?", 'My brother went with them. He wanted to.'], glad: [0, 1],
  },
  {
    id: 'captives', caught: [0, 1, 2], tied: [0, 1], leaves: true,
    first: [
      [{ by: A, text: 'My hands. Thank you. I can feel them again.', secs: 3.2 }, { by: O, text: 'We were only going to market.', secs: 2.6 }],
      [{ by: A, text: "I'd counted nine of them. I'd stopped counting us.", secs: 3.4 }, { by: O, text: "They had a cage for whoever couldn't walk.", secs: 3.2 }],
    ],
    tells: [
      { stop: 'dig', say: { by: A, text: "They're digging {way} of here. That's where we were going.", secs: 4.2, does: D.points } },
      { stop: 'taken', say: { by: A, text: 'They have our whole village, {way} of here.', secs: 4, does: D.points } },
      { stop: 'haulers', say: { by: A, text: 'The rest of them are {way}, with a wagon of stone.', secs: 4, does: D.points } },
    ],
    else: { by: A, text: "Don't go {way} without looking out for {place}.", secs: 4, does: D.points },
    gift: [{ by: O, text: "They never found my purse. We'll walk home. Go on.", secs: 3.6, does: D.gives, gives: [['coin', 8]] }],
    words: ["We'll be all right. It's downhill.", "I've sat enough for one year. Come on.", 'You go on. We know the way from here.'],
  },
  // ---- the people of land-tales.ts `taking`
  {
    id: 'calm-cart', caught: [], calm: true, cast: [1], names: ['Hanna'], when: 'before',
    first: [[{ by: A, text: 'They took my brother off this cart. They left the flour. Who leaves the flour?', secs: 5 }]],
    tells: [{ stop: 'barrow', say: { by: A, text: "They went {way} with him. His name's Jory. He'll be the one complaining.", secs: 5, does: D.points } }],
    else: { by: A, text: 'They went off {way} from here.', secs: 3, does: D.points },
    gift: [{ by: A, text: "Take a loaf. It's what I've got.", secs: 2.8, does: D.gives, gives: [['provisions', 1]] }],
    words: ["I'm staying with the cart. He'd never find it again on his own.", 'Seven sacks. I keep counting them.', "You'll hear Jory before you see him."],
  },
  {
    id: 'barrow', caught: [0, 1, 2, 3], tied: [0, 1], leaves: true, cast: [0, 8, 5, 2], names: ['Jory', 'Solvei', 'Idunn', 'Halla'], brought: 3,
    hush: ['Did Hanna send you? Keep your voice down. My feet are killing me.', "Nothing touches him while his dead are standing. I've had three days to watch.", 'They got my goat as well. Have you seen a goat?', "They brought me on the sledge. He's only got as far as my first name."], once: [0, 2],
    first: [[{ by: A, text: 'He asked my name and wrote it down. Is Hanna all right?', secs: 4 }, { by: O, text: "Everybody in that book was meant to die in his place. He's terrified of dying.", secs: 4.8 }]],
    tells: [], else: VILLAGE_ELSE, gift: [],
    words: ["I'm going home. Is it a long way?", "Don't read it. Whatever you do, don't read it out.", "Two more names and the page was full. He kept saying so.", 'I had a goat with me. Did you see a goat?'],
  },
  {
    id: 'calm-home', caught: [], calm: true, cast: [1, 0], names: ['Hanna', 'Jory'], when: 'after',
    first: [[{ by: A, text: 'Look who came walking down the road, complaining about his feet.', secs: 4 }, { by: O, text: "I was tied to a post for three days. I've every right.", secs: 3.6 }]],
    tells: [], else: VILLAGE_ELSE,
    gift: [{ by: A, text: "All seven sacks went into the oven. Here. No, take it.", secs: 3.6, does: D.gives, gives: [['provisions', 3]] }],
    words: ["He hasn't stopped talking. I don't mind.", 'She counts me now. Like the sacks.'],
  },
  // ---- the people of land-tales.ts `chief`
  {
    id: 'calm-gate', caught: [], calm: true, stays: true, cast: [17, 15, 16], names: ['Morten', 'Goblin', 'Goblin'], when: 'before',
    first: [[{ by: A, text: 'Good morning! Two coins. One for the road, and one so nothing happens to you.', secs: 4.8, takes: ['coin', 2] }]],
    tells: [], else: { by: A, text: "It's quite safe {way}. Only don't stop for {place}.", secs: 4, does: D.points }, gift: [],
    words: ["Somebody's telling them where things are? Who'd do a thing like that?", "If you've anything worth hiding, put it under the hay. And then tell me, so I can keep an eye on it.", "They've never laid a hand on me. I'm careful about that."],
  },
  {
    id: 'calm-leaving', caught: [], calm: true, stays: true, cast: [1], names: ['Sissel'], when: 'before',
    first: [[{ by: A, text: "They took the goat. There's nothing left to take, so I'm going too.", secs: 4.4 }]],
    tells: [{ stop: 'village', say: { by: A, text: "Our village is {way} of here. Whatever you hide there, they find it. The first time.", secs: 5, does: D.points } }],
    else: { by: A, text: "It's {way} you want to look out. {place}.", secs: 3.4, does: D.points }, gift: [],
    words: ['Morten said to put her in the cellar. A goat, in a cellar. And they went straight to the cellar.', "She's brown. She bites. You'd know her.", "I'll go when I've got my breath back."],
  },
  {
    id: 'calm-gate-left', caught: [], calm: true, stays: true, cast: [15], names: ['Goblin'], when: 'after',
    first: [[{ by: A, text: "He's gone {way:calm-back}, with a sack. He's giving it all back. On purpose!", secs: 4.4 }]], tells: [], else: VILLAGE_ELSE, gift: [],
    words: ['Two coins? No. No coins. You just go through.', 'I like the gate. I open it. I shut it.', "I'm not asleep. I'm never asleep."],
  },
  {
    id: 'calm-back', caught: [], calm: true, cast: [1, 17], names: ['Sissel', 'Morten'], when: 'after',
    first: [[{ by: A, text: "She walked home by herself. She'd eaten most of a hat.", secs: 3.8 }, { by: O, text: "That's your kettle. And your spoons. I'm so sorry about the spoons.", secs: 4 }]],
    tells: [], else: VILLAGE_ELSE,
    gift: [{ by: O, text: 'And your two coins. And two of mine. I kept a list.', secs: 3.6, does: D.gives, gives: [['coin', 4]], paid: true }, { by: O, text: "Two coins. I've a list of who I owe. You're not on it, but take them.", secs: 4, does: D.gives, gives: [['coin', 2]], paid: false }],
    words: ["Every door in the village. He's done them all, and now he's starting again.", "Mind the goat. She's had a long week."],
  },
  {
    id: 'calm-barn', caught: [], calm: true, stays: true, cast: [2], names: ['Marta'],
    first: [[{ by: A, text: "They've had everything but the barn. I suppose it's the barn next.", secs: 4.2 }]],
    tells: [], gift: [],
    words: ["There's a ladder in there. That's all there is. It's not even a good one.", "Morten says a barn's no place to hide things. He asked twice what's in it."],
  },
  // ---- the people of land-tales.ts `lamps`
  {
    id: 'calm-signe', caught: [], calm: true, stays: true, cast: [1], names: ['Signe'], when: 'before',
    first: [[{ by: A, text: "Every night they go out, and every evening he makes me light them again. It isn't the oil!", secs: 5.4 }]],
    tells: [{ stop: 'town', say: { by: A, text: "That's the town, {way} of here. Ask the mayor. He'll tell you it's the oil.", secs: 4.8, does: D.points } }],
    else: { by: A, text: 'Mind {place}, {way} of here.', secs: 3, does: D.points }, gift: [],
    words: ["I've filled them, I've trimmed them, I've talked to them. Out they go.", "I'm on my break. I've been on it since Tuesday.", 'It gets cold first. Then they go out, one after the other, down the street. As if somebody walked past.'],
  },
  {
    id: 'calm-town', caught: [], calm: true, stays: true, rooted: true, cast: [13, 11, 12, 14], names: ['Halvard', 'Per', 'Edda', 'Grim'], when: 'day',
    first: [[{ by: A, text: 'It was one night! It was market day!', secs: 3 }, { by: O, text: 'One night a year we put the lamps out, and the animals walk through, with the white stag first. He left them burning.', secs: 6 }, { by: O, text: 'Somebody shot it. He hung the antlers over the inn door. Then it got up, and took every shadow in the street. Look behind us.', secs: 6 }]],
    tells: [{ stop: 'camp', say: { by: O, text: 'And goblins had the antlers off the wall the same night. Their shaman wears them, {way} of here.', secs: 5.4, does: D.points } }],
    else: { by: O, text: 'Look out for {place}, {way} of here.', secs: 3.4, does: D.points }, gift: [],
    words: ["It's the oil. I've written to them about the oil.", "I light them, it puts them out. We've an understanding.", "They're cold, the lot of them. I've run out of blankets. Look behind them. No shadow.", "I've buried a good many people. They all had one."],
  },
  {
    id: 'calm-inn', caught: [], calm: true, stays: true, rooted: true, cast: [7], names: ['Rosa'], when: 'day', also: true,
    first: [[]], tells: [{ stop: 'camp', say: { by: A, text: "Goblins had them off my wall. They went {way}. Good riddance!", secs: 4.2, does: D.points } }], gift: [],
    words: ["The goblins took them. Good riddance. Don't bring them back here!", 'They hung there one night, dripping. On my door!', "Out after dark? Put Fire in whatever you're holding. Wolves can't stand it.", "They're no braver than us, those goblins. They keep fires all round their camp at night. Pour water on one, I say, and see who comes to visit."],
  },
  {
    id: 'calm-lit', caught: [], calm: true, stays: true, rooted: true, cast: [13, 1, 11, 12], names: ['Halvard', 'Signe', 'Per', 'Edda'], when: 'after',
    first: [[{ by: O, text: "They're staying lit! It wasn't the oil!", secs: 3 }, { by: A, text: "One night a year. I've had it put on a sign.", secs: 3.4 }, { by: O, text: "It walked right down the middle. Everybody got theirs back. Per's is a bit long.", secs: 4.6 }]],
    tells: [], else: VILLAGE_ELSE,
    hands: { by: O, text: "Take my can. I won't be needing it.", secs: 3, does: D.gives, item: true },
    gift: [{ by: O, text: "And this was for the oil. We won't need so much now.", secs: 3.4, does: D.gives, gives: [['coin', 20], ['provisions', 2]] }],
    words: ['Nobody shoots anything on market day. That is on the sign too.', "I still say good evening to them. You get used to it.", 'Signe does the ladder now. I hold it.', 'You can put your hand on them. Warm as bread.'],
  },
  {
    id: 'calm-bo', caught: [], calm: true, stays: true, rooted: true, cast: [0], names: ['Bo'], when: 'carter',
    first: [[{ by: A, text: "Quick, in here! Into the light! They don't come in where it's light.", secs: 4 }, { by: A, text: "I've one lamp, and it's a long wood. Will you walk with me? As far as the crossroads.", secs: 4.8 }, { by: A, text: "There's deer that run at it. Stand in their way, or put a wall there. And if it goes out, it wants fire.", secs: 5.4 }]],
    tells: [], gift: [],
    words: ["I only stopped to look at a wheel. Then it was dark.", "Turnips. It's a cart of turnips. I know.", "We go when it's properly dark. No. That's not what I meant."],
  },
  {
    id: 'calm-bo-there', caught: [], calm: true, there: true, stays: true, rooted: true, cast: [0], names: ['Bo'], when: 'carter',
    first: [[{ by: A, text: "I can see the road from here. I can find it by myself. Don't tell anybody I held your sleeve.", secs: 5 }]],
    tells: [], gift: [{ by: A, text: 'Take these. No, not the turnips. Well. Some turnips.', secs: 3.8, does: D.gives, gives: [['provisions', 2], ['coin', 8]] }],
    words: ["I'll sit under my lamp until it's light.", "You didn't hold my sleeve either, if anybody asks."],
  },
  {
    id: 'calm-egil', caught: [], calm: true, stays: true, rooted: true, high: true, cast: [4], names: ['Egil'], when: 'before',
    first: [[{ by: A, text: 'Up here! Is it gone? I thought it was just a big one.', secs: 4 }, { by: A, text: "I shot it. Then it got up. I've been in this tree for a week.", secs: 4.4 }, { by: A, text: "You can't give it anything. It's smoke! You'd have to make it solid first. And then tired.", secs: 4.8 }, { by: A, text: 'It ran into a stone once, and went white all over. Then it looked at me.', secs: 4.6 }]],
    tells: [{ stop: 'oldstones', say: { by: A, text: "It's at the old stones every night, {way}.", secs: 3.4, does: D.points } }], gift: [],
    words: ["I can't shoot it again. I've tried. It goes straight through.", "No, I'm not coming down. You come up.", "There's wolves too, after dark. Put Fire in whatever you're holding and they keep off."],
  },
  {
    id: 'calm-egil-still', caught: [], calm: true, stays: true, rooted: true, high: true, cast: [4], names: ['Egil'], when: 'after',
    first: [[{ by: A, text: 'Are you sure?', secs: 2.4 }]], tells: [], gift: [],
    words: ['Are you quite sure, though?', "I'll give it one more day.", 'It walked right past down there. It looked up. It KNOWS.'],
  },
  ...FURROW_CROWDS,
  ...OATH_CROWDS, ...BELL_CROWDS,
  // ---- the people of land-tales.ts `war`
  {
    id: 'calm-tormod', caught: [], calm: true, stays: true, cast: [TORMOD], names: ['Tormod'], when: 'before',
    first: [[{ by: A, text: "Goblins! They took the post, and my boots. I've carried the fort's letters for nine years and nobody ever wanted one.", secs: 5.8 }, { by: A, text: "They asked if it was Friday yet. I said yes, it's Friday. They were ever so pleased.", secs: 5 }]],
    tells: [{ stop: 'fort', say: { by: A, text: "My sister's at the fort, {way} of here. There's only the eleven of them. Please hurry!", secs: 5, does: D.points } }],
    else: { by: A, text: 'Mind {place}, {way} of here.', secs: 3, does: D.points }, gift: [],
    words: ["One of them can read. He read the captain's letter out loud, and they all sat down and listened.", "It's a long way in socks.", "They folded the letters up again. Very neatly. They took my boots, but they folded the letters."],
  },
  {
    id: 'calm-borghild', caught: [], calm: true, stays: true, rooted: true, cast: [2], names: ['Borghild'], when: 'before',
    first: [[{ by: A, text: "They shout my name on the road. All of them at once. I've never even met a goblin.", secs: 5 }]],
    tells: [{ stop: 'fort', say: { by: A, text: "My nephew's captain of the fort, {way} of here. Ask him. He's gone very quiet.", secs: 4.8, does: D.points } }], gift: [],
    words: ["Borghild! Borghild! At six in the morning.", "He used to make things up as a boy, too.", "I went out and told them to wipe their feet. They did."],
  },
  {
    id: 'calm-eskil', caught: [], calm: true, stays: true, rooted: true, cast: [ESKIL], names: ['Captain Eskil'],
    first: [[{ by: A, text: "The city wanted my soldiers. So I wrote that there were goblins. I'd seen four.", secs: 4.8 }, { by: A, text: "They wanted to know more, so I made it up. Four hundred of them, a warlord, and a shining wagon that nothing can stop.", secs: 6 }, { by: A, text: "Then they robbed the post, and read it. And now they're doing it. All of it. They've even got the wagon.", secs: 5.4 }, { by: A, text: 'I wrote that the fort falls on Friday. I never wrote what time. They keep asking.', secs: 4.8 }]],
    tells: [], gift: [],
    words: ["Lay your traps first. They won't start before you walk out there.", "Fire melts it, and rocks break it. But they've got buckets.", "Whoever you send home along the road can't stand in that line.", "I called him after my aunt. It was the most frightening name I could think of."],
  },
  {
    id: 'calm-tormod-there', caught: [], calm: true, stays: true, rooted: true, cast: [TORMOD], names: ['Tormod'], when: 'after',
    first: [[{ by: A, text: 'Nobody robbed me today. I waited a bit, in case.', secs: 3.8 }]],
    tells: [], hands: { by: A, text: "They gave me my boots back. They'd polished them! You have them. You'll be walking further than me.", secs: 5.2, does: D.gives, item: true }, gift: [],
    words: ["My sister says I'm to have soup, and sit down.", "There's a letter for the captain. From the city. I'm not going to read it."],
  },
  // ---- the people of land-tales.ts `class`
  {
    id: 'calm-solfrid', caught: [], calm: true, stays: true, cast: [1], names: ['Solfrid'], when: 'before',
    first: [[{ by: A, text: "Goblins! They took every kettle I had, and wrote me a receipt. 'One kettle. Paid for Water, second course.'", secs: 6 }, { by: A, text: "It's spelled right. Who teaches goblins to spell?", secs: 3.6 }]],
    tells: [
      { stop: 'waterclass', say: { by: A, text: "They went {way}, to the old mill. In step. With satchels.", secs: 4.2, does: D.points } },
      { stop: 'mine', say: { by: A, text: "The academy keeps a wizard up here, {way}, by the mine. Ask him. He bought a kettle from me once.", secs: 5.2, does: D.points } },
    ],
    else: { by: A, text: 'Mind {place}, {way} of here.', secs: 3, does: D.points }, gift: [],
    words: ["Copper, every one of them. They didn't touch the tin.", "They said please. Then they turned the wagon over.", "'Second course.' There's been a first one, then."],
  },
  {
    id: 'waterclass', caught: [0], cast: [6], names: ['The miller'], hush: ["The wizard took it away to mend. That was in April."],
    first: [[{ by: A, text: "That was my mill's. He said he'd take it away and mend it. That was in April.", secs: 4.8 }, { by: A, text: "And it's been standing out here the whole time, with goblins in front of it. He might have said.", secs: 5 }]],
    tells: [{ stop: 'mine', say: { by: A, text: "It's going back in. There's no Water in any of their rods now. He'll be at the mine, {way} of here.", secs: 5.2, does: D.points } }],
    gift: [{ by: A, text: "I'll have flour again by the evening. Take last year's.", secs: 3.4, does: D.gives, gives: [['provisions', 1]] }],
    words: ["Listen to that. She's turning.", "Sixty goblins, and not one of them asked what a mill is for.", "They sat very still, I'll give them that."],
  },
  {
    id: 'coldclass', caught: [0], cast: [8], names: ['The cheesemaker'], hush: ["It's warm in the cellar. It's never been warm in the cellar."],
    first: [[{ by: A, text: "Forty cheeses, gone soft. The cold in my cellar was older than the farm, and he carried it out here for a lesson.", secs: 5.8 }]],
    tells: [{ stop: 'mine', say: { by: A, text: "I'll have it back down there within the hour. Tell him that. He's at the mine, {way} of here.", secs: 5, does: D.points } }],
    gift: [{ by: A, text: "This one's still good. Eat it today.", secs: 2.8, does: D.gives, gives: [['provisions', 1]] }],
    words: ["He was so polite about it. He wiped his boots.", "Their rods went dark, all at once. Did you see?", "I told him it was for the cheese. He wrote it down."],
  },
  {
    id: 'calm-poles', caught: [], calm: true, stays: true, rooted: true, cast: [2], names: ['Torbjørg'],
    first: [[{ by: A, text: "A new pole after every bell. That's how we do it. I'm out of poles.", secs: 4.4 }, { by: A, text: "He rings it, up there, and then the hill moves. It's moved four times today.", secs: 4.6 }]],
    tells: [{ stop: 'mine', say: { by: A, text: "It's straight up there, {way}. The foreman went to talk to him. That was on Monday.", secs: 4.8, does: D.points } }], gift: [],
    words: ["You sleep with your boots on, that's all.", "My bed's gone across the room twice.", "The door only shuts if you lean on the house."],
  },
  {
    id: 'calm-gaute', caught: [], calm: true, there: true, stays: true, rooted: true, cast: [5, 1], names: ['Gaute', 'Solfrid'], when: 'after',
    first: [[{ by: A, text: "He broke his own staff. I'll see him home to his hut. He asked if anybody had handed in their homework.", secs: 6.2 }, { by: A, text: "Eleven letters he wrote the academy. I've read them now. Somebody should have come.", secs: 5 }, { by: A, text: "Go down and tell them below that it's stopped. They won't believe it.", secs: 4 }]],
    tells: [], hands: { by: O, text: "I've got my kettles back. They're rods now. Here, have one. It goes better if you know how to spell.", secs: 5.4, does: D.gives, item: true }, gift: [],
    words: ["It's stopped. Put your hand on the wall.", "That's staying where it is from now on. I'll sit on it if I have to.", "The small ones have gone home. One of them asked where to hand in the saw.", "He could have just come down and talked to people. They'd have made him soup."],
  },
  {
    id: 'calm-vidar', caught: [], calm: true, stays: true, rooted: true, cast: [VIDAR_FOLK], names: ['Vidar'], when: 'after',
    first: [[{ by: A, text: "You're this year's. Did they send you a letter? They never sent me one.", secs: 4.6 }, { by: A, text: "A farmer could have watered her own field. You'd rather she asked you.", secs: 4.8 }]],
    tells: [], gift: [],
    words: ["They stood up when I came in.", "Sixty of them. Every evening. Nobody was ever late twice.", "If you see any of them, there's a book missing.", "Is it still moving? No. No, I can feel it isn't."],
  },
  // ---- the people of land-tales.ts `lake`
  {
    id: 'calm-liv', caught: [], calm: true, stays: true, cast: [1], names: ['Liv'], when: 'before',
    first: [[{ by: A, text: "I'm the ferrywoman. I'm waiting for the water.", secs: 3.4 }, { by: A, text: "It's Father's brass arms. Where they point, the water gets out of the way. He looked after them till the goblins took them.", secs: 6 }, { by: A, text: 'He went down there to have a look. And now the bell is ringing.', secs: 4 }]],
    tells: [{ stop: 'lake', say: { by: A, text: 'The village is just down the road. It was there before the lake was.', secs: 4.2, does: D.points } }], gift: [],
    words: ['They go by with beds. Down. Never up again.', "You can wade it at the edge. Out there it's over your head, and it carries you off.", 'Stand at an arm and point. It goes where you point. Father let me, once.', "I've had a pike look at me all morning."],
  },
  {
    id: 'calm-liv-home', caught: [], calm: true, stays: true, cast: [1, 5], names: ['Liv', 'Leif'], when: 'after',
    first: [[{ by: A, text: 'It set me down in the street. The whole lake went, and it set me down in the street. Not again.', secs: 5.2 }, { by: O, text: 'I finished their stove, you know. It was a good stove.', secs: 3.8 }]],
    tells: [], gift: [],
    words: ["That's our house. No, that one. Oddny says it's hers.", 'They left the curtains up. They had taste, some of them.', "They were polite about it. They said it smokes when they cook. It doesn't now.", "I'm a ferrywoman. I'll have to think about that."],
  },
  {
    id: 'calm-reidar', caught: [], calm: true, stays: true, door: [-9, -2], cast: [9, 2], names: ['Reidar', 'Oddny'], when: 'after',
    first: [[{ by: A, text: 'Stolen. Did I not say stolen?', secs: 3 }, { by: O, text: "Forty years I told him he forgot to grease them. I've baked him a cake.", secs: 4.8 }]],
    tells: [], gift: [],
    words: ["I rang for the goblins too. You ring for everybody.", 'Two, three and four, it says on them. I only ever had three.', "It's a dry cake. I said nothing.", "I've never lost anybody. Not in forty years, and not today."],
  },
  // ---- the people of land-tales.ts `cult`
  {
    id: 'calm-arvid', caught: [], calm: true, stays: true, cast: [ARVID], names: ['Arvid'], when: 'before',
    first: [[{ by: A, text: "She said she'd be home for supper. On Sunday. It's Thursday.", secs: 4.4 }, { by: A, text: 'Some nice people wanted a mason to look at a hole. So I went up and asked. They were very kind. They gave me a hat.', secs: 5.8 }]],
    tells: [{ stop: 'pit', say: { by: A, text: "It's {way} of here. Follow their banners. It never gets dark up there now. Her name's Ragna.", secs: 5, does: D.points } }],
    else: { by: A, text: 'Mind {place}, {way} of here.', secs: 3, does: D.points }, gift: [],
    words: ["I've laid the table. I lay it every evening.", "It's a warm hat. I don't know what it's for.", "She does like to finish a job."],
  },
  {
    id: 'calm-ragna', caught: [], calm: true, stays: true, rooted: true, bold: true, cast: [RAGNA], names: ['Ragna'], when: 'before',
    first: [[{ by: A, text: "They think the sun's going out, and this one's the spare. It's an old Fire well. It burned too hot, so somebody put a lid on it.", secs: 6.4 }, { by: A, text: 'I told them that. Somebody buried it for a reason. They said yes, because it\'s precious!', secs: 5 }, { by: A, text: "Nothing hurts him while the mirrors shine on him. Break the mirrors, and I'll see to the lid.", secs: 5 }]],
    tells: [], gift: [],
    words: ["Is Arvid all right? Did they give him a hat?", "That's good stone, that lid. Whoever cut it knew what they were doing.", "They've been very polite about it. That's the worst of it."],
  },
  {
    id: 'calm-supper', caught: [], calm: true, stays: true, rooted: true, cast: [RAGNA, ARVID], names: ['Ragna', 'Arvid'], when: 'after',
    first: [[{ by: O, text: 'I said Sunday, she said. And I said, which Sunday?', secs: 4 }, { by: A, text: "It's cold. It's the best supper I've ever had.", secs: 3.4 }]],
    tells: [], hands: { by: A, text: "This is off one of their mirrors. It's good glass. You have it. Mind the edge.", secs: 4.6, does: D.gives, item: true }, gift: [],
    words: ["He's laid the table every night, he says.", "Listen to that. Dark! You can hear it.", "He's keeping the hat."],
  },
  {
    // (they look east, and wait: sun-land.ts brings the sun up once they have been heard out)
    id: 'calm-hill', caught: [], calm: true, stays: true, rooted: true, faces: 0, seated: true, cast: [SUN_PRIEST, 0, 1, 8], names: ['The high priest', 'The baker', 'Sister Ingrid', 'Brother Odd'], when: 'after',
    first: [[{ by: A, text: 'It went down over there. It has never been down this long.', secs: 4 }, { by: O, text: "It's been twenty minutes.", secs: 2.8 }, { by: A, text: "I told them all that we had a spare. What do I tell them now?", secs: 4.2 }, { by: O, text: 'Shh. Look. Is it lighter over there?', secs: 3.4 }]],
    tells: [], gift: [],
    words: ['It always came up before. But I never looked!', 'Should we sing? No. No singing.', "I can bake again on Monday. If there is a Monday."],
  },
];
/** What that village gives for it. */
const WELL_OVER: Saying = { by: O, text: 'We all put something in. Take it, before somebody changes their mind.', secs: 4, does: D.gives, gives: [['coin', 10], ['provisions', 1]] };
/** What the village that tells of it (plainTeller) says once its land's trouble is over, where that has no story (folk.ts plainOver), by where it came from. The land's other villages have only its words in passing. */
const PLAIN_AFTER: Readonly<Record<string, Pick<Crowd, 'first' | 'tells' | 'gift' | 'words'>>> = {
  camp: {
    first: [[{ by: A, text: "Their camp's empty. I went and looked. They'd left the kettle on.", secs: 4.2 }, { by: O, text: "I'm going to leave my door open tonight. Only a bit.", secs: 3.6 }]],
    tells: [], gift: [WELL_OVER], words: ["If you see one of them, he's only lost.", "I've got their kettle. It's a good kettle.", 'My sister can come by now. She can walk. On the road!', 'I still lock the hens in. Foxes.'],
  },
  barrow: {
    first: [[{ by: A, text: "There's no light at the old stones any more. I can see them from my loft.", secs: 4 }, { by: O, text: "They're staying down. We can stop piling stones on everybody.", secs: 4 }]],
    tells: [], gift: [WELL_OVER], words: ["I said hello to my father's grave. He didn't answer. That's how I like it.", 'Tonight it will only be dark. Nothing else.', 'We can bury people there again. I suppose that is good news.', "We've put the spades away."],
  },
  dig: {
    first: [[{ by: A, text: "They've stopped digging. You don't notice a noise like that until it stops.", secs: 4.4 }, { by: O, text: "Somebody will have to fill that hole in. It won't be me.", secs: 3.6 }]],
    tells: [], gift: [WELL_OVER], words: ['They left forty spades. Do you need a spade?', "The sun will come up without any help. It always did.", "Tomorrow I'll sleep until it's light.", "My brother is coming home. He'll want to sing at supper. We'll say no."],
  },
};
/** What the goblins say who stand by somebody else's gate: his words are his. */
const GOBLIN_SAYS = ['He does the talking. We do the standing.', 'We\'re not here to do anything. We\'re here in case.', 'I like your hat. Do you wear it at night?'] as const;
const LIST = CROWDS.map((c) => ({ c, k: STOPS.findIndex((s) => s.id === c.id) }));

/** How far a crowd has got: nobody there; crouching while it lasts; getting up; two of them with the party; about their day (or on their way home). */
export const CROWD_PHASE = { none: 0, caught: 1, rises: 2, talks: 3, lives: 4 } as const;
const P = CROWD_PHASE;
/** Slots of a crowd: `one` and `two` are the places of those who speak, + 1; `told` the stop they spoke of, + 1; `quiet` ticks since they last had to crouch, 0 while they needn't; `owes`: they have something to say to the party yet; `side`: where the second one stands from the first, 1 left or 2 right; `stage`: how far the land's story had got (taleStage) when they last had something new to say, + 1; `again`: they have told the party all they had to say before; `paid`: somebody here has had the party's coins (Saying.takes). */
const S = { phase: 0, t: 1, said: 2, line: 3, lineT: 4, told: 5, one: 6, two: 7, idle: 8, quiet: 9, seat: 10, owes: 11, side: 12, stage: 13, again: 14, paid: 15 } as const;
const SLOTS = 16;
/** Slots of a person: their body + 1, what they do, ticks of it, how many things they have done since, ticks at this one, ticks until they have a word again, the word being said + 1, and whether they have waved. */
const Q = { body: 0, does: 1, t: 2, turn: 3, there: 4, word: 5, says: 6, waved: 7 } as const;
const ONE = 8, PER = SLOTS + B.most * ONE;
export const CROWD_SLOTS = LIST.length * PER;
const at = (g: number, s: number): number => g * PER + s, of = (g: number, n: number, s: number): number => g * PER + SLOTS + n * ONE + s;

const bodyOf = (w: World, g: number, n: number): number => { const i = w.folk!.crowd[of(g, n, Q.body)] - 1; return i >= 0 && w.bodies.kind[i] === KIND.ally ? i : -1; };
let last: { def: RoomDef; spots: { x: number; y: number }[][]; looks: number[][]; met: number[] } | undefined;
/** The spots of a crowd's people, by place: a marker on top of an earlier one is nobody's. */
function spots(w: World, g: number): readonly { x: number; y: number }[] {
  if (last?.def === w.def) return last.spots[g];
  const found = LIST.map(({ c, k }) => {
    const all: { x: number; y: number }[] = [];
    const { out } = castFor(w.def.id, (id) => !!marker(w, id))[k]; // (each village of a land with several has markers of its own)
    for (let n = 0, m = marker(w, `${out}-0`); m && all.length < (c.cast?.length ?? B.most); m = marker(w, `${out}-${++n}`)) { const { x, y } = m; if (all.every((q) => len(q.x - x, q.y - y) > B.spread)) all.push({ x, y }); }
    return all;
  });
  const many = found.map((q, n) => (marker(w, STOPS[LIST[n].k].at) ? q.length : 0)), looks = castOf(w, many);
  last = { def: w.def, spots: found, looks, met: looks.flatMap((q, n) => q.slice(0, many[n])) };
  return found[g];
}
/** Who lives where in a land, by crowd and place (`many`: how many places each has): nobody twice in one village, the captives' three in none, and whoever lives in another village or the lonely house only when nobody else will do. */
function castOf(w: World, many: readonly number[]): number[][] {
  const has = (id: string): boolean => { const s = STOPS.find((q) => q.id === id); return !!s && !!marker(w, s.at); }, used = [...FOLK.grave, ...FOLK.glad, ...FOLK.idle].map(() => 0);
  if (has('hut')) for (const q of FOLK.couple) used[q]++;
  LIST.forEach(({ c }, g) => { if (many[g]) for (const q of c.cast ?? []) used[q === BRIDE ? 7 : q]++; }); // (the innkeeper has her body)
  const deal = (from: readonly number[], what: string): number[] => from.map((q): [number, number] => [used[q] * 0x100000000 + dealt(w.def.id, `${what}-${q}`), q]).sort((a, b) => a[0] - b[0]).map(([, q]) => q);
  const taken = [...deal(FOLK.sits, 'tied').slice(0, 2), deal(FOLK.beside, 'tied')[0]], free = (q: number): boolean => !has('captives') || !taken.includes(q);
  return LIST.map(({ c }, g) => {
    if (c.cast) return [...c.cast];
    if (c.tied) return taken;
    const caught = deal(FOLK.grave.filter(free), c.id).slice(0, c.caught.length), rest = deal([...FOLK.grave, ...FOLK.glad, ...FOLK.idle].filter((q) => free(q) && !caught.includes(q)), c.id);
    const cast = Array.from({ length: B.most }, (_, n) => (c.caught.includes(n) ? caught : rest).shift()!);
    for (const q of cast.slice(0, many[g])) used[q]++;
    return cast;
  });
}
/** Who person n of crowd g is drawn as. */
const lookOf = (w: World, g: number, n: number): number => { spots(w, g); return last!.looks[g][n]; };
/** Everybody the people of this land are drawn as, for whoever has to fetch them. */
export const crowdLooks = (w: World): readonly number[] => { spots(w, 0); return last!.met; };
/** The body of whoever leads crowd `id`, or -1. */
export const crowdBody = (w: World, id: string): number => { const g = LIST.findIndex(({ c }) => c.id === id); return w.folk && g >= 0 ? bodyOf(w, g, 0) : -1; };
/** Has crowd `id` told the party all it had to? And has it begun to, as far as the story has got? */
export const crowdDone = (w: World, id: string): boolean => { const g = LIST.findIndex(({ c }) => c.id === id), f = w.folk?.crowd; return !!f && g >= 0 && f[at(g, S.phase)] === P.lives && !f[at(g, S.owes)] && f[at(g, S.stage)] === landStage(w) + 1; };
/** Is the land's trouble over, and has crowd `id`, which is free by now, not told the party all it has to say of that? */
export const crowdOwes = (w: World, id: string): boolean => { const k = STOPS.findIndex((s) => s.id === id); return w.trip!.stops[k * STOP_SLOTS] === STOP_PHASE.won && !crowdDone(w, id); };
export const crowdHears = (w: World, id: string): boolean => { const g = LIST.findIndex(({ c }) => c.id === id), f = w.folk?.crowd; return !!f && g >= 0 && f[at(g, S.stage)] === landStage(w) + 1 && (crowdDone(w, id) || f[at(g, S.said)] > 0); };
/** Everybody of crowd `id` waves, wherever they look, and has something new to say. */
export function crowdWaves(w: World, id: string): void { const g = LIST.findIndex(({ c }) => c.id === id); if (!w.folk || g < 0) return; const f = w.folk.crowd; phase(w, g, P.lives); f[at(g, S.owes)] = f[at(g, S.again)] = 1; f[at(g, S.said)] = 0; each(w, g, (n) => { does(w, g, n, D.waves); f[of(g, n, Q.says)] = f[of(g, n, Q.word)] = 0; }); }
/** Which crowd and place body i is of. */
function whoIs(w: World, i: number): [number, number] | undefined {
  if (!w.folk || i < MAX_SEATS || w.bodies.arch[i] !== ARCH.bystander) return undefined;
  for (let g = 0; g < LIST.length; g++) for (let n = 0; n < B.most; n++) if (bodyOf(w, g, n) === i) return [g, n];
  return undefined;
}
/** Which crowd body i is one of, by its id. */
export function crowdOf(w: World, i: number): string | undefined { const who = whoIs(w, i); return who && LIST[who[0]].c.id; }
/** Is body i one of a crowd? */
export const isCrowded = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.bystander;
/** Body slot i is somebody else's from now on. */
export function crowdForgets(w: World, i: number): void { for (let g = 0; g < LIST.length; g++) for (let n = 0; n < B.most; n++) if (w.folk!.crowd[of(g, n, Q.body)] === i + 1) w.folk!.crowd[of(g, n, Q.body)] = 0; }
export function crowdDoes(w: World, i: number): { who: number; does: number; t: number; hurries: boolean; gives?: Saying['gives']; fork?: boolean; sits?: boolean } | undefined {
  const who = whoIs(w, i);
  if (!who) return undefined;
  const f = w.folk!.crowd, does = f[of(...who, Q.does)];
  return { who: lookOf(w, ...who), does, t: f[of(...who, Q.t)], hurries: false, ...(hasFork(w, ...who) && { fork: true }), ...(LIST[who[0]].c.seated && !sunRose(w) && { sits: true }), ...(does === D.gives && { gives: script(w, who[0])[f[at(who[0], S.said)]]?.gives }) };
}
function does(w: World, g: number, n: number, what: number): void {
  const f = w.folk!.crowd;
  if (f[of(g, n, Q.does)] !== what) { f[of(g, n, Q.does)] = what; f[of(g, n, Q.t)] = 0; }
}
function phase(w: World, g: number, to: number): void { const f = w.folk!.crowd; f[at(g, S.phase)] = to; f[at(g, S.t)] = f[at(g, S.idle)] = f[at(g, S.line)] = f[at(g, S.lineT)] = 0; }
function appears(w: World, g: number, n: number, what: number, tag: number): void {
  const all = spots(w, g), { door } = LIST[g].c, m = door ? { x: all[0].x + door[0] + n * 0.9, y: all[0].y + door[1] } : all[n], i = spawnAlly(w, ARCH.bystander, m.x, m.y, { face: 0.25 });
  if (i < 0) return; // (no room in the world now: asked again)
  w.trip!.stop[i] = tag + LIST[g].k; w.trip!.place[i] = n;
  w.folk!.crowd.fill(0, of(g, n, 0), of(g, n + 1, 0)); w.folk!.crowd[of(g, n, Q.body)] = i + 1; w.folk!.crowd[of(g, n, Q.does)] = what;
}
function goes(w: World, g: number, n: number): void {
  const i = bodyOf(w, g, n);
  if (i >= 0) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  w.folk!.crowd.fill(0, of(g, n, 0), of(g, n + 1, 0));
}
const each = (w: World, g: number, f: (n: number, i: number) => void): void => { for (let n = 0; n < B.most; n++) { const i = bodyOf(w, g, n); if (i >= 0) f(n, i); } };

/** How far the land has got, as taleStage has it, also where it has no story. */
const landStage = (w: World): number => (plainOver(w) ? 2 : taleStage(w));
/** The village that tells of the end on a land without a story: one that was at peace all along, or else the one that had it worst, once it is free and has told of that. */
const TELLERS = ['calm', 'calm2', 'village', 'besieged', 'taken'] as const;
export const plainTeller = (w: World): string | undefined => TELLERS.find((id) => marker(w, STOPS[STOPS.findIndex((s) => s.id === id)].at));
/** Crowd g as this land has it now: with its story's words for how far it has got (`stage`: landStage). */
function crowdNow(w: World, g: number, stage = w.folk!.crowd[at(g, S.stage)] - 1): Crowd {
  const { c } = LIST[g], tale = taleOf(w);
  if (!tale) { const over = stage === 2 && !c.cast && !c.leaves ? PLAIN_AFTER[plainCause(w) ?? ''] : undefined; return !over ? c : plainTeller(w) === c.id ? { ...c, ...over, glad: undefined } : { ...c, words: over.words, glad: undefined }; }
  if (tale.done && c.id === tale.done.id && (barnBeaten(w) || sunRose(w))) return { ...c, ...tale.done.told };
  const told = stage === 2 ? tale.after[c.id] : (stage === 1 && tale.turns?.told[c.id]) || tale.before[c.id];
  return told ? { ...c, ...told, ...(told.tells && { tells: told.tells.map((t) => ({ ...t, say: { ...t.say, does: D.points } })) }), ...(told.hands && { hands: { ...told.hands, does: D.gives } }), ...(told.words && { glad: undefined }) } : c;
}
function script(w: World, g: number): readonly Saying[] {
  const c = crowdNow(w, g), told = w.folk!.crowd[at(g, S.told)] - 1;
  return [...c.first[dealt(w.def.id, `${c.id}-first`) % c.first.length], ...(told >= 0 ? [c.tells.find((t) => t.stop === STOPS[told].id)?.say ?? c.else].filter((s) => !!s) : []), ...(c.hands ? [c.hands] : []), ...(w.folk!.crowd[at(g, S.again)] && c.gift === LIST[g].c.gift ? [] : c.gift)].filter((s) => s.text && (s.paid === undefined || s.paid === !!w.folk!.crowd[at(g, S.paid)]) && (s.knights === undefined || s.knights === !!w.oath?.land[WON_BITS]));
}
const sayer = (w: World, g: number, by: number): number => w.folk!.crowd[at(g, by === O && w.folk!.crowd[at(g, S.two)] ? S.two : S.one)] - 1;
const NAMES = [['Kell', 'Arne', 'Tarn', 'Pim'], ['Gudrun', 'Ilse', 'Mette', 'Sanne'], ['Old Runa', 'Old Berit', 'Old Tilda', 'Old Aud'], ['Gorm', 'Halvard', 'Osk', 'Rolf'], ['Hagen', 'Stig', 'Torvald', 'Ulf'],
  ['Brand', 'Hauk', 'Magnar', 'Torkel'], ['Wendel', 'Otto', 'Bertil', 'Anselm'], ['Rosa', 'Dagny', 'Bettan', 'Lisbet'], ['Tove', 'Wren', 'Eira', 'Linnet'], ['Elder Aldo', 'Elder Ivar', 'Elder Ove', 'Elder Sten'], ['Nils', 'Tuva', 'Ebbe', 'Saga']] as const;
/** What a person is called: by who they are drawn as (client TRIP_FOLK), and the land. */
const nameOf = (w: World, g: number, n: number): string => { const own = LIST[g].c.names?.[n]; if (own) return own; const all = NAMES[lookOf(w, g, n)]; return all[dealt(w.def.id, `${LIST[g].c.id}-names`) % all.length]; };
/** What the villages have heard of: a word for each stop of this land that the party has beaten (stop-words.ts). */
function newsOf(w: World): string[] {
  const out: string[] = [], st = w.trip!.stops;
  for (let k = 0; k < STOPS.length; k++) {
    const news = STOP_WORDS[STOPS[k].id]?.news;
    if (!news || !marker(w, STOPS[k].at)) continue;
    if (STOPS[k].id === 'carried' && haulPhase(w) === HAUL_PHASE.gone) out.push(GOT_AWAY.news); // (the first slot: trip.ts SS.phase)
    else if (st[k * STOP_SLOTS] === STOP_PHASE.won && st[k * STOP_SLOTS + STOP_MET]) out.push(news);
  }
  return out;
}
/** What person n has to say in passing: every other one in a village whatever they have heard last, if anything. */
const wordsOf = (w: World, g: number, n: number): readonly string[] => { const { c } = LIST[g], news = n % 2 || c.cast || c.leaves || lookOf(w, g, n) === FOLK.child ? [] : newsOf(w); return news.length ? news : ownWords(w, g, n); };
const ownWords = (w: World, g: number, n: number): readonly string[] => { const c = crowdNow(w, g), look = lookOf(w, g, n); return isGoblin(look) && !isGoblin(lookOf(w, g, 0)) ? GOBLIN_SAYS : look === FOLK.child ? CHILD_SAYS : c.glad && isGlad(look) ? c.glad.map((q) => c.words[q]) : c.words; };
const isGoblin = (look: number): boolean => FOLK.goblins.some((q) => q === look);
const isGlad = (look: number): boolean => FOLK.glad.some((q) => q === look);

/** Word number `say` (from 1) of a list that may have grown, or been another, since it was begun. */
const saidOf = (all: readonly string[], say: number): string => all[(say - 1) % all.length];
/** What somebody of a crowd says that one of these seats can hear, the nearest within `d` u. */
export function crowdLine(w: World, seats: readonly number[], within: number): FolkLine | undefined {
  const f = w.folk!.crowd;
  let best: FolkLine | undefined, d = within;
  const hear = (i: number, line: () => FolkLine): void => { for (const q of seats) { const e = len(w.bodies.x[q] - w.bodies.x[i], w.bodies.y[q] - w.bodies.y[i]); if (e < Math.min(d, B.reads)) { d = e; best = line(); } } };
  for (let g = 0; g < LIST.length; g++) {
    const { c, k } = LIST[g];
    const hush = f[at(g, S.phase)] === P.caught ? crowdNow(w, g).hush : undefined;
    if (hush) each(w, g, (n, i) => { if (f[of(g, n, Q.says)]) hear(i, () => ({ key: `${c.id}/hush/${n}`, who: nameOf(w, g, n), text: hush[n], body: i, at: [w.bodies.x[i], w.bodies.y[i]] })); });
    if (f[at(g, S.phase)] < P.talks) continue;
    const calls = c.id === 'calm-bo' ? carterSays(w) : undefined;
    if (calls) each(w, g, (n, i) => hear(i, () => ({ key: `${c.id}/${calls}`, who: nameOf(w, g, n), text: calls, body: i, at: [w.bodies.x[i], w.bodies.y[i]] })));
    const s = f[at(g, S.line)] ? script(w, g)[f[at(g, S.said)]] : undefined;
    if (s) {
      const n = sayer(w, g, s.by), i = bodyOf(w, g, n), told = STOPS[f[at(g, S.told)] - 1];
      if (i >= 0) hear(i, () => ({ key: `${c.id}/${f[at(g, S.said)]}`, who: nameOf(w, g, n), text: s.text.replace(/\{way:([\w-]+)\}/, (_, id) => wayTo(w, STOPS[k].at, STOPS.find((q) => q.id === id))).replace('{way}', wayTo(w, STOPS[k].at, told)).replace('{place}', told?.name ?? ''), body: i, at: [w.bodies.x[i], w.bodies.y[i]] }));
    }
    each(w, g, (n, i) => { const say = f[of(g, n, Q.says)]; if (say) hear(i, () => ({ key: `${c.id}/word/${n}/${say}`, who: nameOf(w, g, n), text: saidOf(wordsOf(w, g, n), say), body: i, at: [w.bodies.x[i], w.bodies.y[i]] })); });
  }
  return best;
}
/** The stops crowds have told the party of. */
export const crowdTold = (w: World): number[] => LIST.flatMap((_, g) => { const f = w.folk!.crowd, k = f[at(g, S.told)] - 1, on = f[at(g, S.said)] + (f[at(g, S.line)] ? 1 : 0); const points = script(w, g).findIndex((q) => q.does === D.points); return k >= 0 && points >= 0 && on > points ? [k] : []; });
/** Who begins to tell this land's story, by their number in STOPS, as long as they have something of it to tell that the party hasn't heard; else -1. */
export const opensNow = (w: World): number => { const t = taleOf(w); return t && taleStage(w) < 2 && !crowdDone(w, t.opens) ? STOPS.findIndex((s) => s.id === t.opens) : -1; };

/** Where the one who speaks stands with a wizard, and where the other does; not in the way of a wedding. */
function besideOf(w: World, g: number, second: boolean, i: number): Post | undefined {
  const p = talksAt(w, g, second, i);
  return p && !LIST[g].c.aisle ? asideOf(w, p[0], p[1]) ?? p : p;
}
function talksAt(w: World, g: number, second: boolean, i: number): Post | undefined {
  const b = w.bodies, seat = w.folk!.crowd[at(g, S.seat)] - 1, lead = bodyOf(w, g, sayer(w, g, A)), from = second && lead >= 0 ? lead : i;
  if (seat < 0) return undefined;
  const dx = b.x[from] - b.x[seat], dy = b.y[from] - b.y[seat], d = len(dx, dy) || 1, ux = dx / d, uy = dy / d;
  if (!second) return [b.x[seat] + ux * B.near, b.y[seat] + uy * B.near];
  // (on the side the first one's arm won't go to, else the one they come from; the same one for as long as they talk)
  const told = STOPS[w.folk!.crowd[at(g, S.told)] - 1], to = told && marker(w, told.at), way = to && (to.x - b.x[from]) * -uy + (to.y - b.y[from]) * ux;
  if (!w.folk!.crowd[at(g, S.side)]) w.folk!.crowd[at(g, S.side)] = (way ? -way : (b.x[i] - b.x[from]) * -uy + (b.y[i] - b.y[from]) * ux) < 0 ? 1 : 2;
  const side = w.folk!.crowd[at(g, S.side)] === 1 ? -1 : 1;
  const by = side * (B.beside + B.deeper * Math.abs(ux));
  return [b.x[seat] + ux * B.near - uy * by, b.y[seat] + uy * B.near + ux * by];
}
/** Has person n a pitchfork in their hands? In the villages of a land where the leaders fall one after another, more of them each time, until it is over. */
const hasFork = (w: World, g: number, n: number): boolean => !!LIST[g].c.forks && n < NEIGHBOURS.forks * leadersBeaten(w) && !taleEnded(w) && works(w, g, n) && lookOf(w, g, n) !== FOLK.child;
const works = (w: World, g: number, n: number): boolean => ![...FOLK.idle, ...FOLK.goblins].some((q) => q === lookOf(w, g, n));
/** What person n does with their day at its `turn`th thing, and where: work, a look round, or a talk with the one beside them in the list, which both come to at the same turn of the day; one pair's turns fall between another's. */
function dayOf(w: World, g: number, n: number): Todo {
  const to = turnOf(w, g, n), by = LIST[g].c.aisle ? undefined : asideOf(w, to.x, to.y);
  return by ? { x: by[0], y: by[1], does: D.looks, pair: -1 } : to;
}
/** The strip that two walk down once the story is over: its first end, the way along it and how long it is. */
interface Aisle { x: number; y: number; ux: number; uy: number; l: number }
function aisleNow(w: World): Aisle | undefined {
  if (!taleEnded(w)) return undefined;
  for (const { c } of LIST) {
    const p = c.aisle && marker(w, `${c.aisle}-0`), q = c.aisle && marker(w, `${c.aisle}-1`);
    if (p && q) { const l = len(q.x - p.x, q.y - p.y) || 1; return { x: p.x, y: p.y, ux: (q.x - p.x) / l, uy: (q.y - p.y) / l, l }; }
  }
  return undefined;
}
const alongOf = (a: Aisle, x: number, y: number): Post => [(x - a.x) * a.ux + (y - a.y) * a.uy, (y - a.y) * a.ux - (x - a.x) * a.uy];
const inAisle = (a: Aisle, [u, off]: Post): boolean => u > -B.clear && u < a.l + B.clear && Math.abs(off) < B.clear - 1e-6;
/** While two walk down an aisle the rest watch from behind those who stand along it: where to, from a point in the way; undefined for any other point. */
function asideOf(w: World, x: number, y: number): Post | undefined {
  const a = aisleNow(w), [u, off] = a ? alongOf(a, x, y) : [0, 0];
  if (!a || !inAisle(a, [u, off])) return undefined;
  const by = (off < 0 ? -B.clear : B.clear) - off;
  return [x - a.uy * by, y + a.ux * by];
}
/** The way from (x, y) to `to` goes round that strip: past whichever corner of it makes for the shortest way, or straight on where the strip isn't between them or nobody can get round. */
function roundAisle(w: World, x: number, y: number, to: Post): Post {
  const a = aisleNow(w);
  if (!a) return to;
  const crosses = (p: Post, q: Post): boolean => { const n = Math.ceil(len(q[0] - p[0], q[1] - p[1])); for (let k = 1; k < n; k++) if (inAisle(a, alongOf(a, p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n))) return true; return false; };
  const here: Post = [x, y], out = asideOf(w, x, y);
  if (out) return clearWay(w, x, y, out[0], out[1]) ? out : to;
  if (!crosses(here, to)) return to;
  const wide = B.clear + 0.3, corners = [-wide, a.l + wide].flatMap((u) => [-wide, wide].map((off): Post => [a.x + a.ux * u - a.uy * off, a.y + a.uy * u + a.ux * off]));
  const open = (p: Post, q: Post): boolean => !crosses(p, q) && clearWay(w, p[0], p[1], q[0], q[1]), far = (p: Post, q: Post): number => len(q[0] - p[0], q[1] - p[1]);
  let go = to, best = Infinity;
  for (const c of corners) {
    if (far(here, c) < 0.3 || !open(here, c)) continue;
    const rest = open(c, to) ? far(c, to) : Math.min(...corners.map((q) => (q !== c && open(c, q) && open(q, to) ? far(c, q) + far(q, to) : Infinity)));
    if (far(here, c) + rest < best) { best = far(here, c) + rest; go = c; }
  }
  return go;
}
interface Todo { x: number; y: number; does: number; pair: number }
function turnOf(w: World, g: number, n: number): Todo {
  const all = spots(w, g), day = Math.floor(w.clock[0] / T(B.works + B.chats) + (n >> 1) * 0.29), turn = day + n;
  const { aisle } = LIST[g].c, ends = aisle ? [0, 1].map((q) => marker(w, `${aisle}-${q}`)) : [];
  if (ends[0] && ends[1]) {
    const to = ends[Math.floor(w.clock[0] / T(B.aisle)) % 2]!, dx = ends[1].x - ends[0].x, dy = ends[1].y - ends[0].y, l = len(dx, dy) || 1, by = n ? 0.6 : -0.6;
    return { x: to.x - (dy / l) * by, y: to.y + (dx / l) * by, does: D.looks, pair: -1 };
  }
  if (LIST[g].c.stays) return { ...all[n], does: D.looks, pair: -1 };
  const pair = n ^ 1, chats = pair < all.length && (day + (n >> 1)) % 3 === 0;
  if (chats) { const m = all[((n >> 1) * 2 + day) % all.length]; return { x: m.x + (n & 1 ? 0.8 : -0.8), y: m.y + 0.4, does: D.stands, pair }; }
  const m = all[(n * 3 + day * 5) % all.length];
  const job = !hasFork(w, g, n) && works(w, g, n) && lookOf(w, g, n) !== FOLK.child ? [D.tends, D.looks, D.fetches][turn % 3] : D.looks;
  if (job === D.tends) { const q = basketBy(all[all.indexOf(m) & ~1]), side = n % 2 ? 1 : -1; return { x: q.x + side * B.bends, y: q.y + 0.1, does: job, pair: -1 }; }
  return { x: m.x + ((n % 3) - 1) * 1.1, y: m.y + 0.6 - (n % 2) * 1.2, does: job, pair: -1 };
}
/** Where a village's spot has its basket: every other one does. */
const basketBy = (m: { x: number; y: number }): { x: number; y: number } => ({ x: m.x + B.basket[0], y: m.y + B.basket[1] });
/** What stands about at a crowd's spots, whoever is there (drawn only: nobody bumps into it): the baskets a village's people bend over, and the posts its captives are tied to. */
export interface CrowdThing { readonly x: number; readonly y: number; readonly what: 'basket' | 'post' }
export function crowdThings(w: World): CrowdThing[] {
  return LIST.flatMap(({ c, k }, g) => {
    if (!marker(w, STOPS[k].at)) return []; // (a land's one village has its spots for whichever stop it is)
    if (c.stays) return [];
    const all = spots(w, g);
    return c.tied ? c.tied.filter((n) => n < all.length).map((n): CrowdThing => ({ ...all[n], what: 'post' })) : all.filter((_, n) => !(n & 1)).map((m): CrowdThing => ({ ...basketBy(m), what: 'basket' }));
  });
}
/** The way home: from the point of a road nearest them on along it, one way. Their own road is `way-<n>` in order where a land has one, `road-<r>-<n>` where it has many. */
function homeward(w: World, i: number): Post | undefined {
  const b = w.bodies, many = !!marker(w, 'road-0-0');
  let near = '', at = 0, d = Infinity;
  for (let r = 0; r === 0 || (many && marker(w, `road-${r}-0`)); r++) {
    const of = many ? `road-${r}` : 'way';
    for (let n = 0, m = marker(w, `${of}-0`); m; m = marker(w, `${of}-${++n}`)) { const e = len(m.x - b.x[i], m.y - b.y[i]); if (e < d) { d = e; near = of; at = n; } }
  }
  const on = [at - 1, at].map((n) => marker(w, `${near}-${n}`)).filter((m) => !!m), m = on.find((q) => clearWay(w, b.x[i], b.y[i], q!.x, q!.y)) ?? on[on.length - 1];
  return m && [m.x, m.y];
}
/** Where body i, person n of crowd g, walks to. */
function postOf(w: World, g: number, n: number, i: number): Post {
  const f = w.folk!.crowd, here: Post = [w.bodies.x[i], w.bodies.y[i]];
  if (f[at(g, S.phase)] === P.talks && (n === sayer(w, g, A) || n === sayer(w, g, O))) return besideOf(w, g, n !== sayer(w, g, A), i) ?? here;
  if (LIST[g].c.leaves) return homeward(w, i) ?? here;
  const to = dayOf(w, g, n);
  if (clearWay(w, here[0], here[1], to.x, to.y)) return [to.x, to.y];
  // (by way of whichever spot in sight brings them nearest; with none, they stay)
  let go = here, d = len(to.x - here[0], to.y - here[1]) - 1;
  for (const q of spots(w, g)) { const e = len(to.x - q.x, to.y - q.y); if (e < d && clearWay(w, here[0], here[1], q.x, q.y) && (LIST[g].c.aisle || !asideOf(w, q.x, q.y))) { d = e; go = [q.x, q.y]; } }
  // (nobody waits in the way of a wedding for want of a way on)
  const by = go === here && !LIST[g].c.aisle ? asideOf(w, here[0], here[1]) : undefined;
  return by && clearWay(w, here[0], here[1], by[0], by[1]) ? by : go;
}

/** A step of whoever is on their way: they are no part of any fight (Archetype.apart), so they walk here and not in enemies.ts, and go round a wizard in their way. */
function steps(w: World, g: number, n: number, i: number): void {
  const f = w.folk!.crowd, b = w.bodies;
  if (f[of(g, n, Q.does)] !== D.goes) return;
  const post = postOf(w, g, n, i), [x, y] = LIST[g].c.aisle ? post : roundAisle(w, b.x[i], b.y[i], post), d = len(x - b.x[i], y - b.y[i]);
  if (d < 0.05) return;
  let [ux, uy] = LIST[g].c.leaves ? steerRound(w, i, x, y) : steer(w, i, x, y, -1);
  const [seat, near] = nearest(w, b.x[i], b.y[i]);
  if (seat >= 0 && near < B.gives && d > near) {
    const sx = (b.x[seat] - b.x[i]) / near, sy = (b.y[seat] - b.y[i]) / near;
    if (sx * ux + sy * uy > 0.1) { // round them, on the side they have less of
      const side = sx * uy - sy * ux > 0 ? 1 : -1, [px, py] = [-sy * side, sx * side];
      if (!clearWay(w, b.x[i], b.y[i], b.x[i] + px, b.y[i] + py)) return;
      ux = px; uy = py;
    }
  }
  turnToward(w, i, atan2Turns(uy, ux), B.turns);
  const step = Math.min((ARCHETYPES[ARCH.bystander].speed * (f[at(g, S.phase)] === P.talks ? B.comes : B.pace) * BODY.pace) / T(1), d);
  b.x[i] += ux * step; b.y[i] += uy * step;
}

/** Is crowd c about at this point of the story, and at this hour? */
const isOut = (w: World, c: Crowd): boolean => c.when === 'carter' ? carterOut(w, c.id) : !c.when || (taleEnded(w) ? c.when === 'after' || !!c.also : c.when === 'before' || (c.when === 'day' && !isDark(w)));
const danger = (w: World, i: number, road: Road): boolean => {
  const b = w.bodies;
  for (let e = MAX_SEATS; e < MAX_BODIES; e++) if (b.kind[e] === KIND.enemy && alive(w, e) && !standsBy(b.arch[e]) && b.arch[e] !== ARCH.lamp && !lordBeaten(w, e) && !road.lurks(w, e) && len(b.x[e] - b.x[i], b.y[e] - b.y[i]) < B.close) return true;
  return false;
};
const crouches = (g: number, n: number): number => (LIST[g].c.tied?.includes(n) ? D.tied : D.cowers);

/** Is crowd q with the party where crowd g is? Not once everybody has left them standing. */
function talksNear(w: World, g: number, q: number): boolean {
  if (w.folk!.crowd[at(q, S.phase)] !== P.talks) return false;
  const m = marker(w, STOPS[LIST[g].k].at), i = bodyOf(w, q, sayer(w, q, A));
  return !!m && i >= 0 && len(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < B.unseen + B.speaks && nearest(w, w.bodies.x[i], w.bodies.y[i])[1] < B.reads;
}
/** The two nearest the party who can see it have the word, if the first is within `d` u; were there any? */
function speakers(w: World, g: number, d: number): boolean {
  const f = w.folk!.crowd, b = w.bodies, by: [number, number][] = [], { cast, high } = LIST[g].c, speaks = (n: number): boolean => !sleeps(w, g, n) && (high || works(w, g, n) || (!!cast && !n)) && (!!cast || !isGlad(lookOf(w, g, n)));
  if (LIST.some((_, q) => q !== g && talksNear(w, g, q))) return false; // (one thing told at a time)
  each(w, g, (n, i) => { const [seat, e] = nearest(w, b.x[i], b.y[i]); if (seat >= 0 && speaks(n) && (high || e < (LIST[g].c.rooted ? B.stood : B.across) || clearWay(w, b.x[i], b.y[i], b.x[seat], b.y[seat]))) by.push([e, n]); });
  by.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (cast) { const near = by[0]?.[0]; by.sort((p, q) => p[1] - q[1]); if (by.length) by[0][0] = near; } // (each has their own words)
  if (!by.length || by[0][0] > d) return false;
  if (cast && (by[0][1] !== 0 || by.length < cast.filter((_, n) => n < 2 && speaks(n)).length)) return false; // (nobody says another's words)
  f[at(g, S.one)] = by[0][1] + 1; f[at(g, S.two)] = (by[1]?.[1] ?? -1) + 1;
  each(w, g, (n) => { f[of(g, n, Q.says)] = 0; });
  f[at(g, S.side)] = 0;
  phase(w, g, P.talks);
  return true;
}
/** Two of them with the party: up to a wizard, and what there is to say. */
function talks(w: World, g: number, road: Road): void {
  const f = w.folk!.crowd, b = w.bodies, one = sayer(w, g, A), lead = bodyOf(w, g, one);
  if (lead < 0) { phase(w, g, P.lives); return; }
  const [seat] = nearest(w, b.x[lead], b.y[lead]);
  f[at(g, S.seat)] = seat + 1;
  const all = script(w, g), s = all[f[at(g, S.said)]], told = STOPS[f[at(g, S.told)] - 1], to = told && marker(w, told.at);
  let ready = seat >= 0, walking = false;
  for (const by of [A, O]) {
    const n = sayer(w, g, by), i = bodyOf(w, g, n);
    if (i < 0 || (by === O && n === one)) continue;
    if (f[at(g, S.line)] && s && sayer(w, g, s.by) === n) {
      does(w, g, n, s.does ?? D.speaks);
      if (s.does === D.points && to) pointTo(w, i, to.x, to.y); else if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]);
      continue;
    }
    const crowds = (seat >= 0 && len(b.x[seat] - b.x[i], b.y[seat] - b.y[i]) < B.near * 0.7) || (by === O && len(b.x[lead] - b.x[i], b.y[lead] - b.y[i]) < B.beside * 0.8);
    const goal = seat >= 0 ? besideOf(w, g, by === O, i) : undefined, off = goal ? len(goal[0] - b.x[i], goal[1] - b.y[i]) : 0, walks = f[of(g, n, Q.does)] === D.goes;
    if (goal && !LIST[g].c.rooted && off > (walks ? 0.5 : crowds ? 0.7 : 1.6) && len(b.x[seat] - b.x[i], b.y[seat] - b.y[i]) < B.speaks && clearWay(w, b.x[i], b.y[i], ...(goal as [number, number]))) { does(w, g, n, D.goes); ready = ready && off < 2.5; walking = true; continue; }
    does(w, g, n, D.stands);
    if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]);
  }
  if (!s) { f[at(g, S.owes)] = 0; phase(w, g, P.lives); return; }
  f[at(g, S.lineT)]++;
  if (f[at(g, S.line)]) {
    if (f[at(g, S.lineT)] === T(B.hands)) { if (s.item) giveStory(w, seat); for (const [item, n] of s.gives ?? []) packGive(w, item, n); if (s.takes && packTake(w, ...s.takes)) LIST.forEach((_, q) => { f[at(q, S.paid)] = 1; }); }
    if (f[at(g, S.lineT)] >= T(s.secs)) { f[at(g, S.line)] = f[at(g, S.lineT)] = 0; f[at(g, S.said)]++; }
    return;
  }
  if (f[at(g, S.lineT)] < T(B.gap)) return;
  if (told && s.does === D.points && road.won(w, f[at(g, S.told)] - 1)) { f[at(g, S.told)] = trouble(w, LIST[g].k, crowdNow(w, g).tells, road); return; }
  const i = bodyOf(w, g, sayer(w, g, s.by));
  if (ready && i >= 0 && nearest(w, b.x[i], b.y[i])[1] < B.begins) { f[at(g, S.line)] = 1; f[at(g, S.lineT)] = 0; f[at(g, S.idle)] = 0; }
  else if (!walking && ++f[at(g, S.idle)] > T(B.tires)) phase(w, g, P.lives); // (the party went on its way: so do these, till it is back)
}
/** Has person n sat down to sleep, now that their story has got that far? */
const sleeps = (w: World, g: number, n: number): boolean => !!crowdNow(w, g).asleep?.includes(n);
/** One who isn't with the party: a wave, a word to whoever stops, and their day. */
function lives(w: World, g: number, n: number, i: number): void {
  if (sleeps(w, g, n)) { does(w, g, n, D.sleeps); return; }
  const f = w.folk!.crowd, b = w.bodies, o = of(g, n, 0), [seat, d] = nearest(w, b.x[i], b.y[i]), { c } = LIST[g], now = f[o + Q.does];
  if (f[o + Q.word] > 0) f[o + Q.word]--;
  if (c.sleeps) { b.down[i] = 2; does(w, g, n, D.stands); return; }
  if (now === D.waves && f[o + Q.t] < T(B.waved)) { if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]); return; }
  if (works(w, g, n) && !f[o + Q.waved] && seat >= 0 && d < B.waves && d > B.stops + 1) { f[o + Q.waved] = 1; does(w, g, n, D.waves); return; }
  if (seat >= 0 && d < (LIST[g].c.high ? B.calls : B.stops) && (now === D.stands || now === D.speaks ? f[o + Q.there] < T(B.stays) : !f[o + Q.word])) {
    if (now !== D.stands && now !== D.speaks) f[o + Q.there] = 0;
    f[o + Q.there]++; faceTo(w, i, b.x[seat], b.y[seat]);
    if (!f[o + Q.says] && !f[o + Q.word] && f[at(g, S.phase)] === P.lives && f[o + Q.there] > T(0.5) && !LIST.some((_, q) => q !== g && talksNear(w, g, q))) { f[o + Q.says] = 1 + (n + dealt(w.def.id, `${c.id}-words`)) % wordsOf(w, g, n).length; f[o + Q.word] = T(B.word); }
    if (f[o + Q.says] && f[o + Q.there] > T(3.6)) f[o + Q.says] = 0;
    does(w, g, n, f[o + Q.says] ? D.speaks : D.stands);
    return;
  }
  f[o + Q.says] = 0;
  if (c.leaves) { if (d > B.unseen) goes(w, g, n); else does(w, g, n, homeward(w, i) ? D.goes : D.stands); return; }
  const to = dayOf(w, g, n), post = postOf(w, g, n, i);
  if (len(to.x - b.x[i], to.y - b.y[i]) > 0.5) {
    if (len(post[0] - b.x[i], post[1] - b.y[i]) < 0.4) does(w, g, n, D.looks); // (no way on from here)
    else if (now === D.goes || f[o + Q.t] > T(2)) does(w, g, n, D.goes);
    return;
  }
  if (to.pair < 0) { if (to.does === D.tends) faceTo(w, i, b.x[i] + (n % 2 ? -1 : 1), b.y[i]); else if (c.stays) turnToward(w, i, c.faces ?? 0.25, 0.75); does(w, g, n, c.faces === undefined ? to.does : D.stands); return; }
  // two who talk: each has the word for a while, and they look at each other
  const other = bodyOf(w, g, to.pair), there = other >= 0 && len(b.x[other] - b.x[i], b.y[other] - b.y[i]) < 2.4;
  if (there) faceTo(w, i, b.x[other], b.y[other]);
  does(w, g, n, there && Math.floor(w.clock[0] / T(2.4)) % 2 === (n & 1) ? D.speaks : D.stands);
}

/** Those who sit tied, or crouch with no enemy near them: a word under their breath to a wizard close by, one of them at a time and the nearest first. */
function hushes(w: World, g: number, road: Road): void {
  const f = w.folk!.crowd, b = w.bodies; let who = -1, d: number = B.hush, busy = false;
  each(w, g, (n, i) => {
    const o = of(g, n, 0), e = nearest(w, b.x[i], b.y[i])[1];
    if (f[o + Q.word] > 0) f[o + Q.word]--;
    if (f[o + Q.says] && ++f[o + Q.there] > T(B.hushed)) f[o + Q.says] = f[o + Q.there] = 0;
    busy ||= f[o + Q.says] > 0;
    if (!f[o + Q.says]) f[o + Q.there] = e < B.hush ? f[o + Q.there] + 1 : 0;
    if (e < d && !f[o + Q.word] && crowdNow(w, g).hush?.[n] && (LIST[g].c.tied || !danger(w, i, road))) { d = e; who = n; }
  });
  if (busy || who < 0 || f[of(g, who, Q.there)] < T(B.hushes)) return;
  f[of(g, who, Q.says)] = 1; f[of(g, who, Q.there)] = 0; f[of(g, who, Q.word)] = LIST[g].c.once?.includes(who) ? -1 : T(B.word + B.hushed);
}

/** Ticks into a land gone on with that its people may step into the picture. */
const BACK = 10;
/** What each crowd has told the party, and whether it has more to say. Whoever was on their way home is home. */
export const crowdKept = (w: World): Kept => {
  const f = w.folk!.crowd, out: Kept = {};
  LIST.forEach(({ c }, g) => {
    if (f[at(g, S.phase)] <= P.caught) return;
    out[`${c.id}.stage`] = f[at(g, S.stage)]; out[`${c.id}.said`] = f[at(g, S.said)]; out[`${c.id}.owes`] = f[at(g, S.owes)]; out[`${c.id}.again`] = f[at(g, S.again)]; out[`${c.id}.paid`] = f[at(g, S.paid)];
    out[`${c.id}.told`] = STOPS[f[at(g, S.told)] - 1]?.id ?? 0;
  });
  return out;
};
export function crowdHad(w: World, had: (name: string) => number): void {
  const f = w.folk!.crowd;
  LIST.forEach(({ c }, g) => {
    const stage = Math.min(3, had(`${c.id}.stage`));
    if (!stage) return;
    phase(w, g, P.lives); f[at(g, S.stage)] = stage;
    f[at(g, S.said)] = had(`${c.id}.said`); f[at(g, S.owes)] = had(`${c.id}.owes`); f[at(g, S.again)] = had(`${c.id}.again`); f[at(g, S.paid)] = had(`${c.id}.paid`); f[at(g, S.told)] = Math.min(STOPS.length, had(`${c.id}.told`));
  });
}
/** Are two of a crowd telling the party something? */
export const crowdTalks = (w: World): boolean => LIST.some((_, g) => w.folk!.crowd[at(g, S.phase)] === P.talks);

export function tickCrowds(w: World, road: Road): void {
  const f = w.folk!.crowd, b = w.bodies;
  for (let g = 0; g < LIST.length; g++) {
    const { c, k } = LIST[g], ph = f[at(g, S.phase)], mid = road.middle(w, k);
    if (!mid) continue;
    // (whoever is telling somebody something as the night comes finishes it, and goes then)
    const byDay = c.when === 'day' && !taleEnded(w);
    if ((!isOut(w, c) || road.left?.(w, c.id)) && !(byDay && ph === P.talks && nearest(w, mid.x, mid.y)[1] < B.unseen)) { if (byDay) { each(w, g, (n) => goes(w, g, n)); if (ph) f.fill(0, at(g, 0), at(g + 1, 0)); continue; } if (ph) { let left = 0; f[at(g, S.line)] = 0; each(w, g, (n, i) => { if (nearest(w, b.x[i], b.y[i])[1] > B.unseen) goes(w, g, n); else { left++; f[of(g, n, Q.says)] = 0; f[of(g, n, Q.t)]++; does(w, g, n, D.stands); } }); if (!left) f.fill(0, at(g, 0), at(g + 1, 0)); } continue; }
    const won = road.won(w, k);
    if (!won) {
      if (!road.laid(w, k)) { if (ph) { for (let n = 0; n < B.most; n++) goes(w, g, n); f.fill(0, at(g, 0), at(g + 1, 0)); } continue; }
      if (ph > P.caught) { for (let n = 0; n < B.most; n++) goes(w, g, n); f.fill(0, at(g, 0), at(g + 1, 0)); } // (laid again)
      if (f[at(g, S.phase)] !== P.caught) phase(w, g, P.caught);
      if (w.clock[0] % T(1) === 0) for (const n of c.caught) if (n < spots(w, g).length && bodyOf(w, g, n) < 0 && (n !== c.brought || haulPhase(w) === HAUL_PHASE.gone)) appears(w, g, n, crouches(g, n), road.tag);
      each(w, g, (n) => { f[of(g, n, Q.t)]++; });
      if (crowdNow(w, g).hush) hushes(w, g, road);
      continue;
    }
    // (captives on their way home are seen to wherever they have got to)
    if ((c.id === 'calm-bo' && carterWalks(w) ? 0 : nearest(w, mid.x, mid.y)[1]) > B.awake && !(c.leaves && ph === P.lives)) continue;
    let some = 0;
    each(w, g, () => { some++; });
    workAdd('bystanders', MAX_BODIES * some);
    f[at(g, S.t)]++;
    each(w, g, (n) => { f[of(g, n, Q.t)]++; });
    const stage = landStage(w) + 1;
    // (a village freed after the land's trouble is over, where that has no story, tells of its own first: as far as that, nothing has changed yet)
    const plain = !taleOf(w) && !c.calm;
    if (ph <= P.caught) f[at(g, S.stage)] = plain ? 1 : stage;
    else if (ph === P.lives && f[at(g, S.stage)] !== stage && !(plain && f[at(g, S.owes)])) { // (the story has moved on: if that gives them something new to say, they say it)
      const was = crowdNow(w, g).first, now = crowdNow(w, g, stage - 1).first;
      f[at(g, S.stage)] = stage;
      if (now !== c.first && now !== was) { if (!f[at(g, S.owes)]) f[at(g, S.again)] = 1; f[at(g, S.owes)] = 1; f[at(g, S.said)] = 0; f[at(g, S.told)] = trouble(w, k, crowdNow(w, g).tells, road); }
    }
    if (ph <= P.caught) {
      each(w, g, (n) => { f[of(g, n, Q.says)] = f[of(g, n, Q.word)] = f[of(g, n, Q.there)] = 0; });
      f[at(g, S.told)] = trouble(w, k, crowdNow(w, g).tells, road);
      if (c.calm) { f[at(g, S.owes)] = 1; phase(w, g, P.lives); } else if (!road.met(w, k)) { if (taleEnded(w)) f[at(g, S.owes)] = 1; phase(w, g, P.lives); } else { f[at(g, S.owes)] = 1; phase(w, g, P.rises); each(w, g, (n) => does(w, g, n, c.tied?.includes(n) ? D.frees : D.rises)); }
      continue;
    }
    // danger again: down, wherever they are, until it is quiet
    let bad = false;
    if (c.bold) bad = !!w.sun && sunRages(w); else if (!(c.id === 'calm-bo' && carterWalks(w))) each(w, g, (_, i) => { bad ||= danger(w, i, road); });
    if (bad) {
      const s = f[at(g, S.line)] && f[at(g, S.lineT)] >= T(B.hands) ? script(w, g)[f[at(g, S.said)]] : undefined;
      if (s?.gives || s?.takes || s?.item) f[at(g, S.said)]++; // (what was handed over isn't given again)
      f[at(g, S.line)] = f[at(g, S.lineT)] = 0; f[at(g, S.quiet)] = 1;
      each(w, g, (n) => { f[of(g, n, Q.says)] = 0; does(w, g, n, works(w, g, n) && !c.bold ? D.cowers : D.looks); });
      continue;
    }
    if (f[at(g, S.quiet)]) { if (++f[at(g, S.quiet)] < T(B.quiet)) continue; f[at(g, S.quiet)] = 0; each(w, g, (n) => does(w, g, n, D.rises)); }
    let rising = false;
    each(w, g, (n) => { const now = f[of(g, n, Q.does)]; if (now !== D.rises && now !== D.frees) return; if (f[of(g, n, Q.t)] < T(now === D.frees ? B.untied : B.up)) rising = true; else does(w, g, n, D.stands); });
    // the animals walk through the street: everybody only looks
    if (c.id === 'calm-bo' && carterWalks(w)) { const now = carterDoes(w); each(w, g, (n) => { f[of(g, n, Q.says)] = 0; does(w, g, n, now === 'goes' ? D.goes : now === 'cowers' ? D.cowers : D.looks); }); continue; }
    if (c.calm && walkHush(w)) { const s = walking(w) ? deerNow(w, 0) : undefined; each(w, g, (n, i) => { f[of(g, n, Q.says)] = 0; does(w, g, n, D.stands); if (s) faceTo(w, i, s.x, s.y); }); }
    else if (ph === P.rises) {
      if (rising) continue;
      if (!speakers(w, g, B.speaks) && f[at(g, S.t)] > T(20)) phase(w, g, P.lives);
    } else if (ph === P.lives && f[at(g, S.owes)]) speakers(w, g, B.begins); // (the party is back)
    if (f[at(g, S.phase)] === P.talks) talks(w, g, road);
    const busy = f[at(g, S.phase)] === P.talks;
    if (!(c.calm && walkHush(w))) each(w, g, (n, i) => {
      if (f[of(g, n, Q.does)] === D.rises || f[of(g, n, Q.does)] === D.frees || (busy && (n === sayer(w, g, A) || n === sayer(w, g, O)))) return;
      if (busy && c.leaves) { const [seat] = nearest(w, b.x[i], b.y[i]); does(w, g, n, D.stands); if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]); return; } // (they go together)
      lives(w, g, n, i);
    });
    each(w, g, (n, i) => steps(w, g, n, i));
    // those who were indoors, or hadn't been caught, are about too once nobody looks (Bo has only just let go of his cart: carter.ts; and all look at the warlord as he gives up, close before the yard that Tormod is in)
    // On a land that is gone on with, everybody is about before the picture is there.
    const back = !!w.trip!.onward[1] && w.clock[0] < BACK, now = back || c.there || (!!c.door && churchOpens(w)) || (c.id === 'calm-tormod-there' && justGaveUp(w));
    if ((!c.leaves || (back && f[at(g, S.owes)])) && (w.clock[0] % T(1) === 0 || now)) spots(w, g).forEach((m, n) => { if (bodyOf(w, g, n) < 0 && (now || (!(c.door && landlordOver(w)) && nearest(w, m.x, m.y)[1] > B.unseen))) appears(w, g, n, D.stands, road.tag); });
  }
}
