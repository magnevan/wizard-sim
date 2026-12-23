/**
 * The storm over the harbor's open sea, south of the ice.
 */
import { isHarbor } from './harbor';
import type { World } from './world';

/** How hard it storms, 0 (calm) to 1. */
export const harborStorm = (w: World): number => (isHarbor(w) ? 1 : 0);
