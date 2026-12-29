import { ARCH } from '@wizard-sim/sim';

/** Is this kind of enemy one of the old stones' (sim stag.ts), drawn by view3d/stag.ts? (view3d/bodies.ts has no model for it.) */
export const isStagFoe = (arch: number): boolean => arch === ARCH.stag || arch === ARCH.herd || arch === ARCH.wolf || arch === ARCH.greyWolf;
