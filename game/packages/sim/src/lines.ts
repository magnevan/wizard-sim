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
  // the sergeant plays the goblin (line-bout.ts), in the practice room only for now
  { key: 'gateLine', who: 'Sergeant', text: "Good. That line's the gate. I'm the goblin. Keep me off it.", seconds: 4.2 },
  { key: 'whenFalls', who: 'Sergeant', text: 'When it falls, hop!', seconds: 2 },
  { key: 'hitHard', who: 'Old soldier', text: 'Now! Hit her hard!', seconds: 2 },
  { key: 'gone', who: 'Sergeant', text: "Gate's gone.", seconds: 1.8 },
  { key: 'goneBram', who: 'Sergeant', text: "Gate's gone, Bram.", seconds: 1.8 },
  { key: 'notPast', who: 'Sergeant', text: "They won't get past that.", seconds: 2.4 },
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
  { key: 'horn', who: 'Sergeant', text: 'Two on the horn, and I come.', seconds: 2.5 },
  { key: 'benchThanks', who: 'Soldier on the bench', text: "That's better than any view. Thank you.", seconds: 3 },
  { key: 'pairThanks', who: 'Soldier on the road', text: 'Oh, thank you. We can walk from here.', seconds: 3 },
  // sounds told in words, for as long as they have none of their own (the audio's hooks are EV.horn and EV.glassJam)
  { key: 'hornTwice', who: 'From the wall', text: 'The horn. Twice.', seconds: 2.5 },
  { key: 'crunch', who: 'Far to the west', text: 'A long, splintering crunch. The glass has stopped.', seconds: 3.5 },
  { key: 'thatWasTwo', who: 'Sergeant', text: "That was two. The gate's ours. The well's yours.", seconds: 3.5 },
] as const satisfies readonly Line[];

export type LineKey = (typeof LIST)[number]['key'];
export const LINES: readonly Line[] = LIST;
export const lineId = (key: LineKey): number => LIST.findIndex((l) => l.key === key);
