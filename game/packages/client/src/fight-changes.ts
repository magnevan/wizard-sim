/** The changes to the game that this build has and fights feel (tools/challenges/changes.mjs, put in by vite.config.ts), and the ratings and notes the repo keeps. */
import NOTES from '../../../tools/challenges/notes.json';
import RATINGS from '../../../tools/challenges/ratings.json';
import type { FightChange, FightNote, KeptRating } from './fight-log';

declare const __FIGHT_CHANGES__: FightChange[] | undefined;
export const CHANGES: readonly FightChange[] = typeof __FIGHT_CHANGES__ === 'undefined' ? [] : __FIGHT_CHANGES__;
export const KEPT_NOTES: readonly FightNote[] = NOTES;
export const KEPT_RATINGS = RATINGS as readonly KeptRating[];
