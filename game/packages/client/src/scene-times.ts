/**
 * When each thing happens in the moments of the land stories in which everything stands still (sim moment.ts), for the picture (view3d) and
 * for its sound (audio/scene-sounds.ts).
 */
import { BELL } from '@wizard-sim/sim';

// the white stag
/** s into each: its head goes back and the smoke rolls out, u/s that this goes; it rears, its hooves come down, u/s that the cracks run; its antlers light up, it gets up, the light runs out, u/s that this goes. */
export const STAG_AT = {
  calls: { head: 1.25, smoke: 1.65, runs: 9, down: 3.7 },
  strikes: { rears: 1.2, lands: 2.05, runs: 21 },
  whole: { glows: 0.35, up: 1, light: 2.5, runs: 9.5 },
} as const;
// the gang's chief
/** The chair hangs where it was carried and nobody has it any more: s in which it turns so that he is seen, at which he looks to one side and the other and one pole drops, and rad it leans by then; and at which it falls with him in it. */
export const HANGS = { turns: 0.7, left: 0.75, right: 1.35, pole: 1.5, ahead: 2, leans: 0.17, falls: 2.45 };
/** u that his poles are carried off the ground. */
export const HIGH = 1.15;
/** s at which that pole hits the ground: it falls at 9 u/s² twice over. */
export const POLE_LANDS = HANGS.pole + Math.sqrt(HIGH / 9);
/** Everybody has come: s at which he gets up; at which the first of them brings a pitchfork down, from each to the next, and at which all do at once; u they lift it and s that takes; rad he looks to each side. */
export const VILLAGE = { up: 0.45, first: 2.15, each: 0.17, all: 4.05, lifts: 0.95, takes: 0.26, looks: 1 };
// the long furrow
/** s that the goblins' load of barley burns. */
export const LOAD_BURNS = 14;
// the lake
/** The Landlord's moments with the brass arm (his clips `tears` and `slips`), s: his three heaves and it comes loose; it lands before him. */
export const ARM_TORN = { heaves: [0.4, 0.85, 1.4], loose: 2.4 }, ARM_LANDS = 1.5;
// the evening class
/** s into his last move that the staff snaps. */
export const SNAPS = 0.9;
/** s into the moment that the hill over the village starts to go, and that it has gone. */
export const SLIDES = [0.35, 2.6] as const;
/** A highwayman's shot, in s of its clip: the bolt goes, and the kick after it ends and he begins to draw the string back. */
export const CROSSBOW = { looses: 0.9, kicks: 1.3 } as const;
// the oath
/** s into the moment he tears his door off (the king's clip `tears`): the horn leaves his hand, his sword goes into the ground, he turns to the door and back to the hollow, and it breaks loose and comes down on its foot; and the horn has landed. */
export const TEARS = { flung: 1.1, sword: 1.42, turns: [1.45, 1.95], torn: 3.02, back: [3.3, 3.9], down: 4.12, horn: 2.6 } as const;
/** u from the way out that his horn comes down. */
export const HORN_LIES = { x: 2.6, y: 1.4 } as const;
// the supper bell
/** s into the troll sitting down and the Cook dropping to the ground (their clips `sit` and `drop`) that they are on the ground; into the pause for the ladle that the troll reaches for it; and into the one it comes out of the empty larder in that it is out. */
export const LADLE = { sits: 0.45, drops: 0.4, reaches: BELL.troll.reaches, out: 1.2 } as const;
