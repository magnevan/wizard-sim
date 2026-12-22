/**
 * The director's drill: walk B's ambush (ambush.ts) in miniature, staged anywhere (the Tools panel's "Director drill",
 * tests): the same scrum, skulkers and rules, with its own numbers.
 */
import { AMBUSH_GROUP, ambushRules, stageAmbush, type AmbushLayout } from './ambush';
import type { World } from './world';

export const DRILL = {
  /** The groups. */
  ...AMBUSH_GROUP,
  /** u from the scrum at which a wizard draws n of it off. */
  peelAt: 7,
  /** s in view before the skulkers turn on the party. */
  seenFor: 3,
  /** Where the skulkers keep busy, from the soldier (u). */
  skulkX: 9, skulkY: -5,
} as const;

const LAYOUT: AmbushLayout = { ring: 1.8, skulk: [DRILL.skulkX, DRILL.skulkY], face: 0.25, line: [0, -0.6], step: [1.3, 0] };

/** The drill's rules, in order (Script.rules, or the dev drill's wrapped director). */
export const DRILL_RULES = ambushRules(DRILL.peelAt, DRILL.seenFor);

/** Stages the drill round (x, y), the soldier's spot, starting the director over. Returns the soldier's body, or -1. */
export const stageDrill = (w: World, x: number, y: number): number => stageAmbush(w, x, y, LAYOUT);
