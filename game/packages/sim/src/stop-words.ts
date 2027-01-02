/**
 * What is said where a stop begins and where it ends (trip.ts): one of those who are there, once as they notice the party; the last of
 * them, who has had enough and runs; whoever stood with the party there, or was freed; and the villages, which have heard of it since
 * (bystanders.ts). A stop whose story gives somebody there a name (land-tales.ts `leads`) has that one's words at its start.
 * why: design/2027-01-02-every-stop-begins-and-ends
 */
import { ARCH } from './archetypes';

export interface StopWords {
  /** The first of these whose speaker is there: the words, and the one kind that says them (without it, anybody who can talk; a soldier is one of those with the party). */
  readonly starts?: readonly (readonly [text: string, arch?: number])[];
  /** s into the fight that those may still be said, where they have a way to come first. */
  readonly until?: number;
  /** The last of them standing, as he runs. */
  readonly ends?: string;
  /** Whoever stood with the party, or was freed there, once it is quiet. */
  readonly after?: string;
  /** A word in passing in the land's villages from then on. */
  readonly news?: string;
}
export const STOP_WORDS: Readonly<Record<string, StopWords>> = {
  cutters: { starts: [['Timber! No, wait. Wizards!']], ends: 'Keep the wood! Keep the axe as well!', news: "They've stopped chopping. There are still some trees left." },
  camp: { starts: [["Who goes there? Nobody! Nobody goes there!"]], ends: 'I only came for the soup!', news: 'The fires are out at their camp. I looked twice.' },
  ambush: { starts: [["Surprise! Leave the cart alone. It's how we get people to stop."]], ends: "It wasn't even a good cart!", news: "That cart on the road is only a cart now." },
  village: { starts: [["Go away! We were here first! Since this morning!"]], ends: "Keep your village! The beds are too long anyway!" },
  toll: { starts: [['Halt! Two coins each. And the hat.']], ends: 'Free today! Everybody goes free today!', news: 'I walked through their gate today. Nobody asked me for anything.' },
  callers: { starts: [['Wizards! Everybody! Come here, everybody!']], ends: 'I shouted and shouted! Where IS everybody?', news: 'No more shouting in the wood. The hens have come out.' },
  overlook: { starts: [["There's some now! Shoot! No, the ones in the hats!"]], ends: 'I said they would come up here! I said so!', news: 'I walked under that slope today without a pot on my head.' },
  diggers: { starts: [['This one is ours! Find your own grave!']], ends: 'They were awake! Nobody said they would be awake!', news: "Now we can fill the graves in again. That's twice this year." },
  march: { starts: [['Form up, men. There is somebody on our road.', ARCH.deadKnight]], news: 'The knight is gone from the road. He always looked so tired.' },
  barricade: { starts: [['Wizards? Good. Get behind the barrels. They keep coming up the road.', ARCH.soldier]], after: "That was their captain. I've looked at that helmet all week.", news: 'The soldiers are asleep by their barrels. You can hear it from here.' },
  pickets: { starts: [["The road is closed! It's for the sun!"]], ends: 'I only joined for the singing!', news: 'You can use the road again, and nobody asks you about the sun.' },
  haulers: { starts: [["Stay back! Do you know what this stone weighs?"]], ends: 'Pull it up yourselves, then!', news: "There's a block of stone on the road. I'd like it for a step." },
  captives: { starts: [["They're ours! They're going to dig!"]], ends: 'Have them! They only complained!' },
  dig: { starts: [["You can't look yet! It isn't finished!"]], ends: 'You dig, then! I have blisters!' },
  taken: { starts: [['This village belongs to the sun now! Kneel, or go round!']], ends: "I'm a baker! I've a shop to open!" },
  brawl: { starts: [['Bets are closed! Who let wizards in?']], ends: 'All bets are off! I want my money back!', news: "They've stopped hitting that stone. I can hear myself think." },
  runaways: { starts: [["Out of the way! You don't want to meet what's behind us!"]], ends: "I'm leaving! I was leaving already!", news: 'When the goblins pack up and go, you start to wonder.' },
  laststand: { starts: [["Is that them? It's only wizards! Get them out of the ring!"]], ends: "Last one standing! That's me! I've won! Goodbye!", news: 'Those goblins had dug in properly. I nearly felt sorry for them.' },
  procession: { starts: [["Make way! It's time for the morning song!"]], ends: "I didn't even know the words!", news: 'They used to walk past singing. I had learnt the second verse.' },
  drill: { starts: [["Left! Right! Left! Those aren't made of straw! Get them!"]], ends: 'The straw ones never hit back!', news: "It's quiet without the marching. Left, right, all day long." },
  potmakers: { starts: [["Don't shout! They're all full! WIZARDS!"]], ends: "Don't drop anything! Run! Carefully!", news: 'Nothing has gone bang for a while. I keep waiting for it.' },
  apiary: { starts: [["Don't wave your arms. They hate that. Oh, never mind. Sting them!"]], ends: 'Not me! Sting THEM!', news: "There's honey again, if you don't mind a sting or two." },
  crossfire: { starts: [['Now! Both sides! And mind you hit them, and not me!']], ends: "I'm coming down! I'm going home!", news: "My brother is out on that road without a shield. I can't look." },
  patrol: { starts: [['Wizards! Get by the wagon, quick. Here they come!', ARCH.soldier]], ends: "I don't even like salt!", after: "That's the last of them. I'd counted us out this morning. Thank you.", news: "The wagon got through. There's salt again." },
  vigil: { starts: [['No further. I keep this grave.', ARCH.deadKnight], ["I'm working here. Still, you'd do nicely. Lie down.", ARCH.necromancer]], news: 'Nobody stands at that grave any more. I can put flowers there.' },
  doorkeepers: { starts: [['The gate is shut. It has been shut for two hundred years.', ARCH.deadKnight]], news: "Nobody keeps the old gate now. First time since my grandmother's day." },
  circle: { starts: [['Shh! We were singing! Now we have to start again!']], ends: 'I never could hold a tune!', news: 'The singing has stopped. I may sleep past sunrise for once.' },
  pyre: { starts: [["Stand back! It's for their own good!"]], ends: "They're getting up! Why are they getting up?", news: 'The smoke has gone. I can hang the washing out.' },
  carried: { starts: [['Take the rope! Go! Go! Go!']], ends: 'Have them back! They bite!', after: "All that way on my back. I saw the sky, and one goblin's chin.", news: 'Our neighbour is home. Sore wrists, and that was all.' },
  stones: { news: "You came out of the ring of stones? People don't, mostly." },
  hold: { starts: [["Who's opening that? We've been trying for a year!"]], until: 8, ends: "Tell us what's in it, at least!", news: 'That old gate is open. I thought it was painted on.' },
  bridge: { starts: [["Now! They're halfway! They can't get off!"]], until: 7, ends: "Don't push! I can't swim! I'm going!", news: 'You can cross the bridge again. I went over and back.' },
  // ---- those of a land's own story, which mostly has the words at their start (bell-land.ts CALLS, land-tales.ts `leads`)
  straw: { ends: 'I stood still for three hours for this!' },
  waterhole: { starts: [['More water! Not on me! On THEM!']], ends: "I'm wet, I'm cold, and I'm going home!" },
  cliff: { ends: "That wasn't in the book!" },
  bedbearers: { ends: "Keep the bed! It's damp!" },
  lakeyard: { ends: 'I never wanted to live by the water!' },
  oldden: { ends: "It's only a puddle! I'll find another one!" },
  lakeknoll: { ends: "I can swim! No, I can't! I'm running!" },
  quilt: { ends: 'Keep the blanket! It has holes in it now!' },
  goatroad: { ends: 'Forget the cheese! Me first!' },
  chainbridge: { ends: 'Nobody knocked! I said somebody should knock!' },
  lastfold: { starts: [['Wizards! Over here, by the fold! This is the last one we have!', ARCH.soldier]], ends: "They're only sheep! Keep them!", after: "That's all of them. And every sheep is still here." },
  fleeces: { ends: 'Have the wool! It itches!' },
  trollpot: { ends: 'Tell him we dropped it! No, tell him it was you!' },
  dugin: { ends: "I'm running away again!" },
};
/** What one of them calls after the party once the sledge is out of reach, what the last of them says then, and what the villages know of it. */
export const GOT_AWAY = { starts: 'Too slow! That one is ours now!', ends: "You'll never find them! I don't even know where they went!", news: 'They got away with one of ours, tied to a sledge. We heard the shouting.' } as const;
/** s that those words last; s after the last blow that whoever was with the party speaks; u from which each is heard. */
export const STOP_SAYS = { starts: 4.2, ends: 4, after: [4.4, 9.4], d: 26 } as const;
/** Who runs when he is the last: whoever has his hands free, or can drop what he holds. */
export const LAST_RUNS: readonly number[] = [ARCH.swarmer, ARCH.grabber, ARCH.caster, ARCH.firepot, ARCH.shieldbearer, ARCH.beekeeper, ARCH.drummer, ARCH.shaman, ARCH.cultist, ARCH.pupil, ARCH.bucketer, ARCH.runaway];
/** Who says something by themselves, and what they are called over their words. */
export const SPEAKS: Readonly<Record<number, string>> = {
  ...Object.fromEntries([ARCH.swarmer, ARCH.grabber, ARCH.caster, ARCH.firepot, ARCH.shieldbearer, ARCH.beekeeper, ARCH.drummer, ARCH.brute, ARCH.wheeler, ARCH.carrier, ARCH.pupil, ARCH.bucketer, ARCH.runaway].map((a) => [a, 'Goblin'])),
  [ARCH.shaman]: 'The shaman', [ARCH.cultist]: 'A cultist', [ARCH.cultPriest]: 'A cultist', [ARCH.cultBruiser]: 'A cultist',
  [ARCH.deadKnight]: 'The dead knight', [ARCH.necromancer]: 'The necromancer', [ARCH.soldier]: 'The soldier',
};
