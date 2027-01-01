import { onTestFinished } from 'vitest';
import { FRIENDLY } from '../src';

/** Turns friendly fire fully on for the test that calls it: for what a hit does to a wizard with a friend as the target, and for the knobs themselves. */
export function friendlyFire(): void {
  const was = { ...FRIENDLY };
  Object.assign(FRIENDLY, { damage: 1, push: 1, control: 1 });
  onTestFinished(() => { Object.assign(FRIENDLY, was); });
}
