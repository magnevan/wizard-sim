import { SPEAKERS, type Place, type SpeakerKey } from './speakers';

/**
 * Every spoken line: who says it (speakers.ts), the words, and how long it stays (talk.ts says when, client captions.ts
 * draws them). The words are placeholders from the design until the script stage
 * (docs/explorations/2026-12-21-first-stage.md). A line's place in this list is its id in the world's state.
 */
export interface Line {
  key: string;
  /** Who says it; a far-off sound told in words has nobody, only the name of where it comes from and the place whose queue it waits in. */
  by?: SpeakerKey;
  who?: string;
  place?: Place;
  text: string;
  seconds: number;
}

const LIST = [
  { key: 'postings', by: 'teacher', text: 'Postings will have to be after lunch. The main gate is short of hands this morning. Go and see the sergeant, please.', seconds: 5.5 },
  { key: 'greet', by: 'sergeant', text: "You're what they sent? Something got through this morning, and everyone's on the wall.", seconds: 4.5 },
  { key: 'greet2', by: 'sergeant', text: "These three are what's left, and we hold this gate till the horn blows twice. Let me see you stay on your feet.", seconds: 5 },
  { key: 'both', by: 'sergeant', text: 'Both at once!', seconds: 2 },
  { key: 'hitBack', by: 'sergeant', text: "They don't hit back. I do.", seconds: 2.5 },
  { key: 'notUs', by: 'sergeant', text: 'Once. Not us.', seconds: 2 },
  { key: 'dontWalk', by: 'sergeant', text: "Don't walk. Hop!", seconds: 2.5 },
  { key: 'better', by: 'sergeant', text: 'Better.', seconds: 2 },
  { key: 'wontShut', by: 'oldSoldier', text: "It won't shut off! Get in under the arms and break it!", seconds: 3.5 },
  // the sergeant plays the goblin (line-bout.ts), in the practice room only for now
  { key: 'gateLine', by: 'sergeant', text: "Good. That line's the gate. I'm the goblin. Keep me off it.", seconds: 4.2 },
  { key: 'whenFalls', by: 'sergeant', text: 'When it falls, hop!', seconds: 2 },
  { key: 'hitHard', by: 'oldSoldier', text: 'Now! Hit her hard!', seconds: 2 },
  { key: 'gone', by: 'sergeant', text: "Gate's gone.", seconds: 1.8 },
  { key: 'goneBram', by: 'sergeant', text: "Gate's gone, Bram.", seconds: 1.8 },
  { key: 'notPast', by: 'sergeant', text: "They won't get past that.", seconds: 2.4 },
  { key: 'choked', by: 'orderly', text: "The Life well's choked with vines. We can't get near it for thorns, and nobody down there can mend it.", seconds: 5 },
  { key: 'mend', by: 'sergeant', text: 'You mend machines.', seconds: 2 },
  { key: 'mostly', by: 'sergeant', text: 'Mostly.', seconds: 1.8 },
  { key: 'thatsUs', by: 'sergeant', text: "That's us. You: main gate, over the bridge. Stay together.", seconds: 4 },
  { key: 'wellLight', by: 'slingSoldier', text: "You used to see the well's light from here.", seconds: 3.5 },
  { key: 'notYet', by: 'roadGuard', text: "Not that way yet. The well's choked, and we need it.", seconds: 3.5 },
  { key: 'goOn', by: 'roadGuard', text: "Road's lit. Go on.", seconds: 2.5 },
  { key: 'thorns', by: 'nurse', text: "You're here for the well? Good. Mind the thorns.", seconds: 3.5 },
  { key: 'going', by: 'nurse', text: "She's going! Somebody, quick!", seconds: 2.5 },
  { key: 'feeds', by: 'nurse', text: 'Cut the vines off the tent lines and it will reach the beds!', seconds: 3.5 },
  { key: 'haveThis', by: 'comingNurse', text: 'I have this one. See to the others.', seconds: 3 },
  { key: 'horn', by: 'sergeant', text: 'Two on the horn, and I come.', seconds: 2.5 },
  { key: 'benchThanks', by: 'benchSoldier', text: "That's better than any view. Thank you.", seconds: 3 },
  { key: 'pairThanks', by: 'pairSoldier', text: 'Oh, thank you. We can walk from here.', seconds: 3 },
  // sounds told in words, for as long as they have none of their own (the audio's hooks are EV.horn and EV.glassJam)
  { key: 'hornTwice', who: 'From the wall', place: 'battery', text: 'The horn. Twice.', seconds: 2.5 },
  { key: 'crunch', who: 'Far to the west', place: 'battery', text: 'A long, splintering crunch. The glass has stopped.', seconds: 3.5 },
  { key: 'thatWasTwo', by: 'gateSergeant', text: "That was two. The gate's ours. The well's yours.", seconds: 3.5 },
  { key: 'gotIn', by: 'youngGuard', text: 'Goblins got in! The sergeant needs hands at the main gate.', seconds: 3.5 },
  { key: 'thisWay', by: 'youngGuard', text: 'This way!', seconds: 2 },
  { key: 'practice', by: 'youngGuard', text: 'Practice goblins. Cut us a way through!', seconds: 3 },
  { key: 'mends', by: 'youngGuard', text: "You mend machines, don't you? You'll have plenty to do today.", seconds: 4 },
  { key: 'comeOn', by: 'youngGuard', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'watchIt', by: 'youngGuard', text: "Hey! Watch that thing, I'm on your side!", seconds: 2.5 },
  { key: 'helpHere', by: 'youngGuardAtYard', text: "Sergeant! Help's here.", seconds: 2.5 },
  { key: 'followMe', by: 'leadOrderly', text: "Stay close. It's down this road.", seconds: 3 },
  { key: 'comeAlong', by: 'leadOrderly', text: "Please. They can't wait.", seconds: 2.5 },
  { key: 'cutThrough', by: 'leadOrderly', text: "I can't get through that. Cut it!", seconds: 3 },
  { key: 'hereWeAre', by: 'leadOrderlyThere', text: 'Here. Come and see the well.', seconds: 3 },
] as const satisfies readonly Line[];

export type LineKey = (typeof LIST)[number]['key'];
export const LINES: readonly Line[] = LIST;
export const lineId = (key: LineKey): number => LIST.findIndex((l) => l.key === key);
/** The name over a line, and the place it is said in. */
export const lineWho = (l: Line): string => (l.by ? SPEAKERS[l.by].who : l.who ?? '');
export const linePlace = (l: Line): Place => (l.by ? SPEAKERS[l.by].place : l.place!);
