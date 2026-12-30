/** Every fight to rate, a round to a file, the newest round first. */
import type { Challenge, Round } from './challenge';
import { HURLS_1 } from './hurls-1';
import { PAIRS_1 } from './pairs-1';
import { ROUND_1 } from './round-1';
import { PLANS_1 } from './round-1-plans';
import { THORNS_1, THORNS_2 } from './thorns-1';
import { WAVES } from './waves';

export { PLACES } from './challenge';
export type { Challenge, Foe, Foes, Group, Guess, Round } from './challenge';
export const ROUNDS: readonly Round[] = [HURLS_1, THORNS_1, THORNS_2, PAIRS_1, ROUND_1, PLANS_1, WAVES];
export const CHALLENGES: readonly Challenge[] = ROUNDS.flatMap((r) => r.fights);
