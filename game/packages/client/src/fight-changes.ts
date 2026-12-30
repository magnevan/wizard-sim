/** The changes to the game that this build has and fights feel (tools/challenges/changes.mjs, put in by vite.config.ts), and the ratings and notes the repo keeps. */
import NOTES from '../../../tools/challenges/notes.json';
import RATINGS from '../../../tools/challenges/ratings.json';
import type { FightChange, FightNote, KeptRating } from './fight-log';

declare const __FIGHT_CHANGES__: FightChange[] | undefined;
export const CHANGES: readonly FightChange[] = typeof __FIGHT_CHANGES__ === 'undefined' ? [] : __FIGHT_CHANGES__;
/** `at`: when this build's commit reached main; `of`: the same for the builds that the repo's ratings and notes were made on. */
declare const __BUILT__: { at: string | null; of: Record<string, string> } | undefined;
const TIMES = typeof __BUILT__ === 'undefined' ? { at: null, of: {} as Record<string, string> } : __BUILT__;
/** Kept with a rating or a note, so that a later build knows which changes it was played without. */
export const BUILT: { built?: string } = TIMES.at ? { built: TIMES.at } : {};
const built = (commit = ''): { built?: string } => (TIMES.of[commit] ? { built: TIMES.of[commit] } : {});
export const KEPT_NOTES: readonly FightNote[] = (NOTES as FightNote[]).map((n) => ({ ...n, ...built(n.build) }));
export const KEPT_RATINGS: readonly KeptRating[] = (RATINGS as KeptRating[]).map((r) => ({ ...r, ...built(r.commit) }));
