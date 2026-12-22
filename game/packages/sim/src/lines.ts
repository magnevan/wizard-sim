/**
 * Every spoken line: who says it, the words, and how long its caption stays (talk.ts shows them, client captions.ts
 * draws them). The words are placeholders from the design until the script stage
 * (docs/explorations/2026-12-21-first-stage.md). A line's place in this list is its id in the world's state.
 */
export interface Line { key: string; who: string; text: string; seconds: number }

const LIST = [
  { key: 'postings', who: 'Master', text: 'Postings will have to be after lunch. The main gate is short of hands this morning. Go and see the sergeant, please.', seconds: 5.5 },
  { key: 'greet', who: 'Sergeant', text: "You're what they sent? Something got through this morning, and everyone's on the wall.", seconds: 4.5 },
  { key: 'greet2', who: 'Sergeant', text: "These three are what's left, and we hold this gate till the horn blows twice. Let me see you stay on your feet.", seconds: 5 },
  { key: 'both', who: 'Sergeant', text: 'Both at once!', seconds: 2 },
  { key: 'hitBack', who: 'Sergeant', text: "They don't hit back. I do.", seconds: 2.5 },
  { key: 'notUs', who: 'Sergeant', text: 'Once. Not us.', seconds: 2 },
  { key: 'dontWalk', who: 'Sergeant', text: "Don't walk. Hop!", seconds: 2.5 },
  { key: 'better', who: 'Sergeant', text: 'Better.', seconds: 2 },
  { key: 'wontShut', who: 'Old soldier', text: "It won't shut off! Get in under the arms and break it!", seconds: 3.5 },
  { key: 'choked', who: 'Orderly', text: "The Life well's choked with vines. We can't get near it for thorns, and nobody down there can mend it.", seconds: 5 },
  { key: 'mend', who: 'Sergeant', text: 'You mend machines.', seconds: 2 },
  { key: 'mostly', who: 'Sergeant', text: 'Mostly.', seconds: 1.8 },
  { key: 'thatsUs', who: 'Sergeant', text: "That's us. You: main gate, over the bridge. Stay together.", seconds: 4 },
  { key: 'wellLight', who: 'Wounded guard', text: "You used to see the well's light from here.", seconds: 3.5 },
  { key: 'notYet', who: 'Guard', text: "Not that way yet. The well's choked, and we need it.", seconds: 3.5 },
  { key: 'goOn', who: 'Guard', text: "Road's lit. Go on.", seconds: 2.5 },
  { key: 'thorns', who: 'Nurse', text: "You're here for the well? Good. Mind the thorns.", seconds: 3.5 },
  { key: 'going', who: 'Nurse', text: "She's going! Somebody, quick!", seconds: 2.5 },
  { key: 'feeds', who: 'Nurse', text: 'Cut the vines off the tent lines and it will reach the beds!', seconds: 3.5 },
  { key: 'haveThis', who: 'Nurse', text: 'I have this one. See to the others.', seconds: 3 },
  { key: 'benchThanks', who: 'Soldier on the bench', text: "That's better than any view. Thank you.", seconds: 3 },
  { key: 'pairThanks', who: 'Soldier on the road', text: 'Oh, thank you. We can walk from here.', seconds: 3 },
  // a sound told in words, for as long as it has none of its own (the audio's hook is EV.glassJam)
  { key: 'crunch', who: 'Far to the west', text: 'A long, splintering crunch. The glass has stopped.', seconds: 3.5 },
  { key: 'gotIn', who: 'Young guard', text: 'Goblins got in! The sergeant needs hands at the main gate.', seconds: 3.5 },
  { key: 'thisWay', who: 'Young guard', text: 'This way!', seconds: 2 },
  { key: 'practice', who: 'Young guard', text: 'Practice goblins. Cut us a way through!', seconds: 3 },
  { key: 'mends', who: 'Young guard', text: "You mend machines, don't you? You'll have plenty to do today.", seconds: 4 },
  { key: 'comeOn', who: 'Young guard', text: 'Come on! This way!', seconds: 2.5 },
  { key: 'watchIt', who: 'Young guard', text: "Hey! Watch that thing, I'm on your side!", seconds: 2.5 },
  { key: 'helpHere', who: 'Young guard', text: "Sergeant! Help's here.", seconds: 2.5 },
  { key: 'followMe', who: 'Orderly', text: "Stay close. It's down this road.", seconds: 3 },
  { key: 'comeAlong', who: 'Orderly', text: "Please. They can't wait.", seconds: 2.5 },
  { key: 'cutThrough', who: 'Orderly', text: "I can't get through that. Cut it!", seconds: 3 },
  { key: 'hereWeAre', who: 'Orderly', text: 'Here. Come and see the well.', seconds: 3 },
] as const satisfies readonly Line[];

export type LineKey = (typeof LIST)[number]['key'];
export const LINES: readonly Line[] = LIST;
export const lineId = (key: LineKey): number => LIST.findIndex((l) => l.key === key);
