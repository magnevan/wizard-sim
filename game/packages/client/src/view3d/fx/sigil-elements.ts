import { EL } from '@wizard-sim/sim';
import type { RGB } from './standins-batch';

// A saturated rim holds the colour on pale paving. The HDR centre stays visible at a few pixels.
export const cores: Record<number, [RGB, RGB]> = {
  [EL.lightning]: [
    [0.24, 0.12, 1.5],
    [3, 2.8, 5],
  ],
  [EL.fire]: [
    [1, 0.055, 0.002],
    [4, 1.1, 0.045],
  ],
  [EL.cold]: [
    [0.024, 0.44, 1.4],
    [1.25, 3.2, 5],
  ],
  [EL.ice]: [
    [0.01, 0.65, 0.85],
    [1.4, 4, 4],
  ],
  [EL.water]: [
    [0.015, 0.36, 0.58],
    [1.35, 3, 3.5],
  ],
  [EL.arcane]: [
    [1, 0.002, 0.45],
    [5, 1.45, 3.8],
  ],
  [EL.earth]: [
    [0.37, 0.092, 0.012],
    [2.1, 0.93, 0.12],
  ],
  [EL.life]: [
    [0.007, 0.66, 0.08],
    [0.5, 3, 0.45],
  ],
  [EL.steam]: [
    [0.54, 0.54, 0.64],
    [3, 3, 3],
  ],
};

