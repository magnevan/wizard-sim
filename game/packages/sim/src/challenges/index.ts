/** Every fight to rate, a round to a file, the newest round first. */
import type { Challenge, Round } from './challenge';
import { ROUND_1 } from './round-1';
import { PLANS_1 } from './round-1-plans';

export type { Challenge, Foe, Foes, Group, Guess, Round } from './challenge';
export const ROUNDS: readonly Round[] = [ROUND_1, PLANS_1];
export const CHALLENGES: readonly Challenge[] = ROUNDS.flatMap((r) => r.fights);
