/** Sizes of the fights to rate, and who their enemies are (challenge.ts plays them, made.ts checks one that is made while somebody plays). */
import { ARCH } from './archetypes';
import type { Foe } from './challenges';

export const CHALLENGE = {
  /** Where each wizard begins, u from the start: close together, so that a friend is no nearer the enemies than a step. */
  seats: [[0, 0], [1.6, 0], [-1.6, 0], [0, -1.6]],
  /** The enemies keep their places until a wizard is this near one of them (u) or hurts one, as on the roads: you walk up to a fight, ready or not. */
  near: 8,
  /** What a wizard sees, u to either side, up and down the screen, with a body's width to spare: who comes later begins outside it where the fight says so (Challenge.roams). */
  sees: { side: 23, up: 20, down: 13 },
} as const;

export const FOE_ARCH: Readonly<Record<Foe, number>> = {
  goblin: ARCH.swarmer, 'powder goblin': ARCH.swarmer, archer: ARCH.caster, brute: ARCH.brute, shieldbearer: ARCH.shieldbearer, grabber: ARCH.grabber, shaman: ARCH.shaman, 'wheel bearer': ARCH.wheeler,
  'fire pots': ARCH.firepot, drummer: ARCH.drummer, 'war drum': ARCH.wardrum, ballista: ARCH.boltcart, 'brute with rider': ARCH.carrier, beekeeper: ARCH.beekeeper,
  skeleton: ARCH.skeleton, 'dead knight': ARCH.deadKnight, necromancer: ARCH.necromancer, cultist: ARCH.cultist, 'cult bruiser': ARCH.cultBruiser, 'cult priest': ARCH.cultPriest,
  apprentice: ARCH.rival, wizard: ARCH.rival, 'master wizard': ARCH.rival,
  shade: ARCH.shade, follower: ARCH.follower, 'tall shade': ARCH.tallShade,
  crossbowman: ARCH.crossbow, roper: ARCH.roper, 'door woman': ARCH.doorwoman, fencer: ARCH.fencer, captain: ARCH.captain,
};
