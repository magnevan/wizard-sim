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
  // the sergeant's lesson (yard-lesson.ts)
  { key: 'dangerous', by: 'sergeant', text: "It's dangerous out there. You need to learn to fight. Make yourself a blade.", seconds: 5 },
  { key: 'hitOne', by: 'sergeant', text: 'Now hit a goblin.', seconds: 2 },
  { key: 'many', by: 'sergeant', text: "When there's a lot of them round you, do this.", seconds: 3 },
  { key: 'notRight', by: 'sergeant', text: "That's not right. We hit it too hard!", seconds: 2.2 },
  { key: 'hitMiddle', by: 'sergeant', text: 'Hit the middle, hard! Stop it!', seconds: 2.8 },
  { key: 'comeHere', by: 'sergeant', text: "Out there they hit back. Come here, I'll show you how to get out of the way.", seconds: 4.4 },
  { key: 'again', by: 'sergeant', text: 'Again.', seconds: 1.2 },
  { key: 'thatllDo', by: 'sergeant', text: "That'll do.", seconds: 1.8 },
  { key: 'lampOut', by: 'orderly', text: "This is filled at the Life well. Without it I can't help any of them.", seconds: 4.2 },
  { key: 'choked', by: 'orderly', text: "The Life well's choked with vines. We can't get near it for thorns, and nobody down there can mend it.", seconds: 5 },
  { key: 'mend', by: 'sergeant', text: 'You mend machines.', seconds: 2 },
  { key: 'mostly', by: 'sergeant', text: 'Mostly.', seconds: 1.8 },
  // the academy's horn, told in words over its two blasts (EV.horn)
  { key: 'hornTwice', who: 'From the wall', place: 'yard', text: 'The horn. Twice.', seconds: 2.5 },
  { key: 'thatsUs', by: 'sergeant', text: "That's us. You, go with her and get that well mended!", seconds: 4 },
  { key: 'wellLight', by: 'slingSoldier', text: "You used to see the well's light from here.", seconds: 3.5 },
  { key: 'notYet', by: 'roadGuard', text: "Not that way yet. The well's choked, and we need it.", seconds: 3.5 },
  { key: 'goOn', by: 'roadGuard', text: 'You mended the well? They need you up at the battery.', seconds: 4 },
  { key: 'thorns', by: 'nurse', text: "You're here for the well? Good. Mind the thorns.", seconds: 3.5 },
  { key: 'going', by: 'nurse', text: "She's going! Somebody, quick!", seconds: 2.5 },
  // the camp (camp.ts): Bram, the row beside him, and a row further off that nobody is at
  { key: 'himFirst', by: 'nurse', text: 'Him first!', seconds: 2 },
  { key: 'bramUp', by: 'bram', text: "Ha! Didn't know you lot could do that.", seconds: 2.4 },
  { key: 'wholeRow', by: 'nurse', text: 'That whole row!', seconds: 2 },
  { key: 'overHere', by: 'farNurse', text: 'Over here! This row!', seconds: 2.2 },
  { key: 'moreUp', by: 'wellSoldier', text: "There are more of us up the road who can't walk this far. Follow the lamps.", seconds: 5 },
  { key: 'haveThis', by: 'comingNurse', text: 'I have this one. See to the others.', seconds: 3 },
  { key: 'pairCall', by: 'pairSoldier', text: "Over here! He can't walk any further.", seconds: 3.5 },
  { key: 'benchCall', by: 'benchSoldier', text: "Go on up. I'm only sitting till my leg holds.", seconds: 3.5 },
  { key: 'benchThanks', by: 'benchSoldier', text: "Oh! It doesn't even hurt! Thank you!", seconds: 2.6 },
  { key: 'benchOff', by: 'benchSoldier', text: "Then I'm no use on a bench. They're short of hands at the camp!", seconds: 3.5 },
  { key: 'pairThanks', by: 'pairSoldier', text: "Look at you, you're standing! Thank you!", seconds: 2.6 },
  { key: 'pairOff', by: 'pairSoldier', text: "We'll go and help the others. They need you up at the battery!", seconds: 3.5 },
  // the battery's end
  { key: 'keepAt', by: 'gateSergeant', text: "Keep at them! I've got the gate!", seconds: 3 },
  { key: 'getItLit', by: 'gateSergeant', text: 'That crystal runs the battery and the wall. Get it lit.', seconds: 4 },
  { key: 'goWest', by: 'gateSergeant', text: "It'll close from here to the bridge. Past that it's gone dark.", seconds: 4.5 },
  { key: 'alongWall', by: 'westGuide', text: 'This way, along the wall!', seconds: 2.5 },
  { key: 'comeOnWest', by: 'westGuide', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'itsDead', by: 'westGuide', text: "That's the one. Get them off it!", seconds: 3 },
  // the shield fight (flame.ts)
  { key: 'putItUp', by: 'lineGuard', text: "That's Shield. Put one up, you'll want it past here.", seconds: 3.5 },
  { key: 'cantClose', by: 'lineGuard', text: "It can't close! Burn that cart!", seconds: 3 },
  { key: 'stamping', by: 'lineGuard', text: "They're stamping it out!", seconds: 2.5 },
  { key: 'needLife', by: 'lineGuard', text: "I'm hurt! Help me up!", seconds: 3 },
  { key: 'itHolds', by: 'lineGuard', text: "It's shut. It'll hold!", seconds: 3 },
  { key: 'noWater', by: 'newsGuard', text: "Some got past you! They've got torches, and there's no water!", seconds: 4.5 },
  // the dry basin (basin.ts)
  { key: 'offMyWell', by: 'wellKeeper', text: "Get them off my well! I can't leave the stone!", seconds: 3.5 },
  { key: 'nowTheWell', by: 'wellKeeper', text: 'Now the well! Never mind the fire, look at me!', seconds: 3.5 },
  { key: 'itsComing', by: 'bucketHand', text: "It's coming! There's water!", seconds: 3 },
  { key: 'gotAway', by: 'bucketHand', text: "The rest went for the guards' yard! Down the road!", seconds: 3.5 },
  // the yard's fire is out, and the way to the harbor (yard-fire.ts, harbor-folk.ts)
  { key: 'savedMe', by: 'fireBram', text: "That's twice you've saved me.", seconds: 2.6 },
  { key: 'inSummer', by: 'fireBram', text: 'In summer?', seconds: 1.8 },
  { key: 'seaFrozen', by: 'dockWorker', text: "The sea's frozen! They're walking in!", seconds: 3.2 },
  // (and back on the quay: dock-worker.ts)
  { key: 'stoppedCold', by: 'dockWorker', text: 'You stopped the cold! Now the lighthouse has gone wild!', seconds: 4 },
  { key: 'onTheIce', by: 'dockWorker', text: "They're on the ice! Get back here!", seconds: 3 },
  { key: 'roadClear', by: 'dockWorker', text: "The road's clear! The quarry hammer won't stop!", seconds: 3.8 },
  { key: 'gotIn', by: 'youngGuard', text: 'Goblins got in! The sergeant needs hands at the main gate.', seconds: 3.5 },
  { key: 'thisWay', by: 'youngGuardOnWay', text: 'This way!', seconds: 2 },
  { key: 'mends', by: 'youngGuardOnWay', text: "You mend machines, don't you? You'll have plenty to do today.", seconds: 4 },
  { key: 'comeOn', by: 'youngGuardOnWay', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'watchIt', by: 'youngGuardOnWay', text: "Hey! Watch that thing, I'm on your side!", seconds: 2.5 },
  { key: 'theSergeant', by: 'youngGuardAtYard', text: "That's the sergeant. She'll teach you to defend yourself.", seconds: 3.5 },
  { key: 'followMe', by: 'leadOrderly', text: "Stay close. It's down this road.", seconds: 3 },
  { key: 'comeAlong', by: 'leadOrderly', text: "Please. They can't wait.", seconds: 2.5 },
  { key: 'cutThrough', by: 'leadOrderly', text: "I can't get through that. Cut it!", seconds: 3 },
  { key: 'hereWeAre', by: 'leadOrderlyThere', text: 'Here. Come and see the well.', seconds: 3 },
  // the soldier on the lawn (ambush.ts): as a wizard first heals him, once the goblins round him are down, and as he goes
  { key: 'startled', by: 'ambushSoldier', text: 'Whoa! Was that you? That feels good!', seconds: 2.6 },
  { key: 'lawnDown', by: 'ambushSoldier', text: "I'm hurt! Help me up!", seconds: 3 },
  { key: 'thanks', by: 'ambushSoldier', text: 'Thank you!', seconds: 2 },
  { key: 'toCamp', by: 'ambushSoldier', text: "They'll need a sword down at the camp. I'll go!", seconds: 3 },
  // the sergeant at the hanging ring, once it has slipped back on her twice (court-fight.ts)
  { key: 'cantShift', by: 'courtSergeant', text: "I can't shift it! Hit it with something heavy!", seconds: 3.8 },
  { key: 'listen', by: 'courtSergeant', text: 'Listen. Nothing.', seconds: 3 },
] as const satisfies readonly Line[];

export type LineKey = (typeof LIST)[number]['key'];
export const LINES: readonly Line[] = LIST;
export const lineId = (key: LineKey): number => LIST.findIndex((l) => l.key === key);
/** The name over a line, and the place it is said in. */
export const lineWho = (l: Line, w: World): string => (l.by ? SPEAKERS[l.by].name?.(w) ?? SPEAKERS[l.by].who : l.who ?? '');
export const linePlace = (l: Line): Place => (l.by ? SPEAKERS[l.by].place : l.place!);
