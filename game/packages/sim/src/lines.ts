import { SPEAKERS, type Place, type SpeakerKey } from './speakers';
import type { World } from './world';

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
  /** A place's name, large, in place of a sound's box. */
  title?: boolean;
  text: string;
  seconds: number;
}

const LIST = [
  // the opening's first words, in the middle of the view
  { key: 'academy', who: 'The Academy', place: 'court', title: true, text: 'Graduation morning', seconds: 4 },
  { key: 'yourTurn', by: 'teacher', text: 'Your turn. Come and light your lamp.', seconds: 3.5 },
  { key: 'notYourFault', by: 'teacher', text: "Not your fault. That's the third thing this morning.", seconds: 3.2 },
  { key: 'postings', by: 'teacher', text: 'Go. Your postings can wait.', seconds: 3 },
  { key: 'wontShut', by: 'oldSoldier', text: "It won't shut off! Get in under the arms and break it!", seconds: 3.5 },
  // the sergeant plays the goblin (line-bout.ts)
  { key: 'gateLine', by: 'sergeant', text: "Good. That line's the gate. I'm the goblin. Keep me off it.", seconds: 4.2 },
  { key: 'whenFalls', by: 'sergeant', text: 'When it falls, hop!', seconds: 2 },
  { key: 'hitHard', by: 'oldSoldier', text: 'Now! Hit her hard!', seconds: 2 },
  { key: 'gone', by: 'sergeant', text: "Gate's gone.", seconds: 1.8 },
  { key: 'goneBram', by: 'sergeant', text: "Gate's gone, Bram.", seconds: 1.8 },
  { key: 'notPast', by: 'sergeant', text: "They won't get past that.", seconds: 2.4 },
  { key: 'lampOut', by: 'orderly', text: "This is filled at the Life well. Without it I can't help any of them.", seconds: 4.2 },
  { key: 'choked', by: 'orderly', text: "The Life well's choked with vines. We can't get near it for thorns, and nobody down there can mend it.", seconds: 5 },
  { key: 'mend', by: 'sergeant', text: 'You mend machines.', seconds: 2 },
  { key: 'mostly', by: 'sergeant', text: 'Mostly.', seconds: 1.8 },
  // the academy's horn, told in words over its two blasts (EV.horn)
  { key: 'hornTwice', who: 'From the wall', place: 'yard', text: 'The horn. Twice.', seconds: 2.5 },
  { key: 'thatsUs', by: 'sergeant', text: "That's us. You: main gate, over the bridge. Stay together.", seconds: 4 },
  { key: 'wellLight', by: 'slingSoldier', text: "You used to see the well's light from here.", seconds: 3.5 },
  { key: 'notYet', by: 'roadGuard', text: "Not that way yet. The well's choked, and we need it.", seconds: 3.5 },
  { key: 'goOn', by: 'roadGuard', text: 'You mended the well? They need you up at the battery.', seconds: 4 },
  { key: 'thorns', by: 'nurse', text: "You're here for the well? Good. Mind the thorns.", seconds: 3.5 },
  { key: 'going', by: 'nurse', text: "She's going! Somebody, quick!", seconds: 2.5 },
  { key: 'feeds', by: 'nurse', text: 'Cut the vines off the tent lines and it will reach the beds!', seconds: 3.5 },
  { key: 'moreUp', by: 'wellSoldier', text: "There are more of us up the road who can't walk this far. Follow the lamps.", seconds: 5 },
  { key: 'haveThis', by: 'comingNurse', text: 'I have this one. See to the others.', seconds: 3 },
  { key: 'pairCall', by: 'pairSoldier', text: "Over here! He can't walk any further.", seconds: 3.5 },
  { key: 'benchCall', by: 'benchSoldier', text: "Go on up. I'm only sitting till my leg holds.", seconds: 3.5 },
  { key: 'benchThanks', by: 'benchSoldier', text: "That's better than any view. Thank you.", seconds: 3 },
  { key: 'pairThanks', by: 'pairSoldier', text: 'Oh, thank you. We can walk from here.', seconds: 3 },
  // the battery's end
  { key: 'keepAt', by: 'gateSergeant', text: "Keep at them! I've got the gate!", seconds: 3 },
  { key: 'getItLit', by: 'gateSergeant', text: 'That crystal runs the battery and the wall. Get it lit.', seconds: 4 },
  { key: 'goWest', by: 'gateSergeant', text: "It'll close from here to the bridge. Past that there's another well, and it's gone dark. Go, before they find the hole!", seconds: 7 },
  { key: 'comeOnWest', by: 'westGuide', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'itsDead', by: 'westGuide', text: "That's the one. It's dead.", seconds: 3 },
  { key: 'gotIn', by: 'youngGuard', text: 'Goblins got in! The sergeant needs hands at the main gate.', seconds: 3.5 },
  { key: 'thisWay', by: 'youngGuardOnWay', text: 'This way!', seconds: 2 },
  { key: 'practice', by: 'youngGuardOnWay', text: 'Practice goblins. Cut us a way through!', seconds: 3 },
  { key: 'mends', by: 'youngGuardOnWay', text: "You mend machines, don't you? You'll have plenty to do today.", seconds: 4 },
  { key: 'comeOn', by: 'youngGuardOnWay', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'watchIt', by: 'youngGuardOnWay', text: "Hey! Watch that thing, I'm on your side!", seconds: 2.5 },
  { key: 'theSergeant', by: 'youngGuardAtYard', text: "That's the sergeant. She'll teach you to defend yourself.", seconds: 3.5 },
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
export const lineWho = (l: Line, w: World): string => (l.by ? SPEAKERS[l.by].name?.(w) ?? SPEAKERS[l.by].who : l.who ?? '');
export const linePlace = (l: Line): Place => (l.by ? SPEAKERS[l.by].place : l.place!);
