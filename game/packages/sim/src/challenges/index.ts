/** Every fight to rate, a round to a file, the newest round first. */
import { BARN_1 } from './barn-1';
import type { Challenge, Round } from './challenge';
import { GROUNDS_1 } from './grounds-1';
import { RULES_1 } from './rules-1';
import { RULES_2 } from './rules-2';
import { RULES_3 } from './rules-3';
import { SIDES_1 } from './sides-1';
import { CASTERS_1 } from './casters-1';
import { RIVALS_1 } from './rivals-1';
import { EDGE_1 } from './edge-1';
import { AFTER_1 } from './after-1';
import { HURLS_1 } from './hurls-1';
import { PAIRS_1 } from './pairs-1';
import { ROUND_1 } from './round-1';
import { PLANS_1 } from './round-1-plans';
import { THORNS_1, THORNS_2 } from './thorns-1';
import { POST_1 } from './post-1';
import { CISTERN_1 } from './cistern-1';
import { MIGHT_1 } from './might-1';
import { ROOMS_1 } from './rooms-1';
import { MORE_1 } from './more-1';
import { SHADES_1 } from './shades-1';
import { GANG_1 } from './gang-1';
import { MINE_1 } from './mine-1';
import { WAVES } from './waves';

export { LAYOUTS, type Layout } from './layouts';
export { FEELINGS, PLACES } from './challenge';
export { BOONS, FLOORS, SHAPES, WHOM, type Act, type Boon, type Door, type Effect, type Hall, type Part, type Spot, type Thing, type When } from './set-piece';
export type { Box, Challenge, Feeling, OwnPlace, Foe, Foes, Group, Guess, MineBlock, MineWay, Pressure, Round } from './challenge';
export const ROUNDS: readonly Round[] = [BARN_1, RIVALS_1, GANG_1, SHADES_1, CISTERN_1, MINE_1, MORE_1, CASTERS_1, POST_1, MIGHT_1, ROOMS_1, RULES_3, RULES_1, RULES_2, SIDES_1, EDGE_1, AFTER_1, GROUNDS_1, HURLS_1, THORNS_1, THORNS_2, PAIRS_1, ROUND_1, PLANS_1, WAVES];
export const CHALLENGES: readonly Challenge[] = ROUNDS.flatMap((r) => r.fights);
/** The six fights for the player's next sitting: on top of the fights' list (client fight-session.ts), and behind the lobby's small doors (lobby.ts). */
export const NEXT_UP: readonly Challenge[] = ['edge-crowd-3', 'bones-for-knights', 'four-kinds-of-trouble', 'kegs-while-they-call', 'bruisers-and-mender', 'front-and-sides'].map((id): Challenge => CHALLENGES.find((f) => f.id === id)!);
