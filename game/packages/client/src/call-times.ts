import type { MomentName } from '@wizard-sim/sim';

/** s into the necromancer's call (sim moment.ts) that the blade is in the ground, that the first soul comes up and the last, and that the lantern comes down and the wave runs out: for what is seen (view3d/grave-magic.ts) and heard (audio/moment-sounds.ts). */
export const CALL = { strike: 0.78, first: 0.9, last: 1.95, down: 2.72 } as const;
/** Is this pause one of his? Others stand still for somebody else. */
export const isHis = (name: MomentName): boolean => name === 'knights' || name === 'everybody' || name === 'alone';
